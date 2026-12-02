import { Router, Request, Response, NextFunction } from "express";
import { z } from "zod";
import { Invoice, Sale, SaleItem, Return, MedicineBatch, StockMovement } from "../models/index.js";
import { authenticate, requirePermission, requireStaff } from "../middleware/auth.js";
import { validateBody } from "../middleware/errorHandler.js";
import { AppError, runInTransaction } from "../utils/errors.js";
import { recordAuditLog } from "../services/auditService.js";

const router = Router();
router.use(authenticate, requireStaff);

const returnSchema = z.object({
  invoiceNumber: z.string().min(3),
  reason: z.string().min(3),
  refundMethod: z.enum(["CASH", "STORE_CREDIT", "CARD"]).default("CASH"),
  restoreToBatch: z.boolean().optional().default(true),
  items: z
    .array(
      z.object({
        saleItemId: z.string().min(1),
        quantity: z.number().int().positive(),
      })
    )
    .min(1),
});

router.get("/lookup/:invoiceNumber", requirePermission("RETURNS"), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const clean = String(req.params.invoiceNumber).trim().toUpperCase();
    const invoice = await Invoice.findOne({ tenantId: req.tenantId!, invoiceNumber: clean }).lean();
    if (!invoice || !invoice.saleId) {
      throw new AppError("Invoice not found for this pharmacy.", 404, "INVOICE_NOT_FOUND");
    }

    const sale = await Sale.findOne({ _id: invoice.saleId, tenantId: req.tenantId! })
      .populate("cashierId", "name")
      .lean();
    const saleItems = await SaleItem.find({ tenantId: req.tenantId!, saleId: invoice.saleId })
      .populate("medicineId", "brandName genericName strength")
      .lean();

    const items = saleItems.map((it) => ({
      ...it,
      returnableQuantity: Math.max(0, it.quantity - it.returnedQuantity),
    }));

    res.json({ success: true, data: { invoice, sale, items } });
  } catch (err) {
    next(err);
  }
});

router.get("/", requirePermission("RETURNS"), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const returns = await Return.find({ tenantId: req.tenantId! })
      .populate("processedBy", "name role")
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();
    res.json({ success: true, data: returns });
  } catch (err) {
    next(err);
  }
});

router.post(
  "/",
  requirePermission("RETURNS"),
  validateBody(returnSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { invoiceNumber, reason, refundMethod, restoreToBatch, items } = req.body;
      const cleanInv = invoiceNumber.trim().toUpperCase();
      const returnNumber = `RET-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 90000)}`;

      const createdReturn = await runInTransaction(async (session) => {
        const invoice = await Invoice.findOne({ tenantId: req.tenantId!, invoiceNumber: cleanInv }).session(session);
        if (!invoice || !invoice.saleId) {
          throw new AppError("Original invoice not found.", 404, "INVOICE_NOT_FOUND");
        }

        const sale = await Sale.findOne({ _id: invoice.saleId, tenantId: req.tenantId! }).session(session);
        if (!sale) throw new AppError("Original sale record not found.", 404, "SALE_NOT_FOUND");

        const saleItems = await SaleItem.find({ tenantId: req.tenantId!, saleId: sale._id }).session(session);
        let refundAmount = 0;
        const returnLines = [];

        for (const reqItem of items) {
          const orig = saleItems.find((s) => s._id.toString() === reqItem.saleItemId);
          if (!orig) throw new AppError("Invalid sale item in return request.", 400, "INVALID_ITEM");

          const returnable = orig.quantity - orig.returnedQuantity;
          if (reqItem.quantity > returnable) {
            throw new AppError(
              `Cannot return ${reqItem.quantity} units of ${orig.medicineName}. Max returnable: ${returnable}`,
              400,
              "EXCEEDS_RETURNABLE"
            );
          }

          const lineRefund = Number((reqItem.quantity * orig.unitPrice).toFixed(2));
          refundAmount += lineRefund;

          orig.returnedQuantity += reqItem.quantity;
          await orig.save({ session });

          if (restoreToBatch) {
            const batch = await MedicineBatch.findOne({ _id: orig.batchId, tenantId: req.tenantId! }).session(session);
            if (batch) {
              batch.quantity += reqItem.quantity;
              if (batch.expiryDate > new Date()) batch.status = "ACTIVE";
              await batch.save({ session });

              await StockMovement.create(
                [
                  {
                    tenantId: req.tenantId!,
                    branchId: sale.branchId,
                    medicineId: orig.medicineId,
                    batchId: orig.batchId,
                    movementType: "RETURN",
                    quantity: reqItem.quantity,
                    balanceAfter: batch.quantity,
                    referenceId: returnNumber,
                    referenceType: "CUSTOMER_RETURN",
                    notes: `Return on ${cleanInv}: ${reason}`,
                    createdBy: req.auth!.id,
                  },
                ],
                { session }
              );
            }
          }

          returnLines.push({
            saleItemId: orig._id,
            medicineId: orig.medicineId,
            batchId: orig.batchId,
            batchNumber: orig.batchNumber,
            medicineName: orig.medicineName,
            quantity: reqItem.quantity,
            unitRefundPrice: orig.unitPrice,
            totalRefund: lineRefund,
            restoredToBatch: restoreToBatch,
          });
        }

        const allReturned = saleItems.every((s) => s.quantity === s.returnedQuantity);
        sale.status = allReturned ? "REFUNDED" : "PARTIALLY_REFUNDED";
        await sale.save({ session });

        const [retDoc] = await Return.create(
          [
            {
              tenantId: req.tenantId!,
              branchId: sale.branchId,
              returnNumber,
              invoiceId: invoice._id,
              invoiceNumber: cleanInv,
              saleId: sale._id,
              processedBy: req.auth!.id,
              reason,
              refundAmount: Number(refundAmount.toFixed(2)),
              refundMethod,
              items: returnLines,
              status: "COMPLETED",
            },
          ],
          { session }
        );

        return retDoc;
      });

      await recordAuditLog({
        tenantId: req.tenantId!,
        actorType: "USER",
        actorId: req.auth!.id,
        actorRole: req.auth!.role,
        action: "RETURN_PROCESSED",
        resourceType: "Return",
        resourceId: createdReturn._id.toString(),
        details: { returnNumber, invoiceNumber: cleanInv, refundAmount: createdReturn.refundAmount },
      });

      res.status(201).json({ success: true, data: createdReturn });
    } catch (err) {
      next(err);
    }
  }
);

export default router;

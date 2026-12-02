import { Router, Request, Response, NextFunction } from "express";
import { z } from "zod";
import {
  Purchase,
  PurchaseItem,
  MedicineBatch,
  StockMovement,
  Supplier,
  Branch,
} from "../models/index.js";
import { authenticate, requirePermission, requireStaff } from "../middleware/auth.js";
import { validateBody } from "../middleware/errorHandler.js";
import { AppError, runInTransaction } from "../utils/errors.js";

const router = Router();
router.use(authenticate, requireStaff);

const purchaseSchema = z.object({
  supplierId: z.string().min(1),
  branchId: z.string().optional(),
  invoiceReference: z.string().optional(),
  taxAmount: z.number().min(0).default(0),
  notes: z.string().optional(),
  receiveImmediately: z.boolean().default(true),
  items: z
    .array(
      z.object({
        medicineId: z.string().min(1),
        batchNumber: z.string().min(2),
        manufacturingDate: z.string().optional(),
        expiryDate: z.string(),
        quantity: z.number().int().positive(),
        unitPrice: z.number().min(0),
        sellingPrice: z.number().min(0).optional(),
      })
    )
    .min(1),
});

router.get("/", requirePermission("PURCHASES"), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const purchases = await Purchase.find({ tenantId: req.tenantId! })
      .populate("supplierId", "companyName phone")
      .populate("branchId", "name code")
      .populate("createdBy", "name")
      .sort({ createdAt: -1 })
      .lean();

    const poIds = purchases.map((p) => p._id);
    const items = await PurchaseItem.find({ tenantId: req.tenantId!, purchaseId: { $in: poIds } })
      .populate("medicineId", "brandName strength")
      .lean();

    const map = new Map<string, typeof items>();
    for (const it of items) {
      const k = it.purchaseId.toString();
      if (!map.has(k)) map.set(k, []);
      map.get(k)!.push(it);
    }

    res.json({
      success: true,
      data: purchases.map((p) => ({ ...p, items: map.get(p._id.toString()) || [] })),
    });
  } catch (err) {
    next(err);
  }
});

router.post(
  "/",
  requirePermission("PURCHASES"),
  validateBody(purchaseSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = req.body;
      const supplier = await Supplier.findOne({ _id: data.supplierId, tenantId: req.tenantId! });
      if (!supplier) throw new AppError("Supplier not found.", 404, "SUPPLIER_NOT_FOUND");

      let branchId = data.branchId || req.auth?.branchId;
      if (!branchId) {
        const b = await Branch.findOne({ tenantId: req.tenantId! });
        branchId = b?._id.toString();
      }
      if (!branchId) throw new AppError("Branch is required.", 400, "NO_BRANCH");

      const refNo = `PO-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 90000)}`;
      const subtotal = data.items.reduce(
        (s: number, it: { quantity: number; unitPrice: number }) => s + it.quantity * it.unitPrice,
        0
      );
      const totalAmount = Number((subtotal + (data.taxAmount || 0)).toFixed(2));

      const created = await runInTransaction(async (session) => {
        const [po] = await Purchase.create(
          [
            {
              tenantId: req.tenantId!,
              branchId,
              referenceNo: refNo,
              invoiceReference: data.invoiceReference,
              supplierId: supplier._id,
              status: data.receiveImmediately ? "RECEIVED" : "PENDING",
              subtotal,
              taxAmount: data.taxAmount || 0,
              totalAmount,
              notes: data.notes,
              createdBy: req.auth!.id,
              receivedAt: data.receiveImmediately ? new Date() : undefined,
            },
          ],
          { session }
        );

        for (const item of data.items) {
          const lineTotal = Number((item.quantity * item.unitPrice).toFixed(2));
          await PurchaseItem.create(
            [
              {
                tenantId: req.tenantId!,
                purchaseId: po._id,
                medicineId: item.medicineId,
                batchNumber: item.batchNumber.toUpperCase(),
                manufacturingDate: item.manufacturingDate ? new Date(item.manufacturingDate) : undefined,
                expiryDate: new Date(item.expiryDate),
                quantity: item.quantity,
                unitPrice: item.unitPrice,
                totalPrice: lineTotal,
              },
            ],
            { session }
          );

          if (data.receiveImmediately) {
            const sellPrice = item.sellingPrice || Number((item.unitPrice * 1.25).toFixed(2));
            const existingBatch = await MedicineBatch.findOne({
              tenantId: req.tenantId!,
              branchId,
              medicineId: item.medicineId,
              batchNumber: item.batchNumber.toUpperCase(),
            }).session(session);

            let batchId;
            let balanceAfter = item.quantity;
            if (existingBatch) {
              existingBatch.quantity += item.quantity;
              existingBatch.initialQuantity += item.quantity;
              existingBatch.status = "ACTIVE";
              await existingBatch.save({ session });
              batchId = existingBatch._id;
              balanceAfter = existingBatch.quantity;
            } else {
              const [newBatch] = await MedicineBatch.create(
                [
                  {
                    tenantId: req.tenantId!,
                    branchId,
                    medicineId: item.medicineId,
                    batchNumber: item.batchNumber.toUpperCase(),
                    manufacturingDate: item.manufacturingDate ? new Date(item.manufacturingDate) : undefined,
                    expiryDate: new Date(item.expiryDate),
                    purchasePrice: item.unitPrice,
                    sellingPrice: sellPrice,
                    quantity: item.quantity,
                    initialQuantity: item.quantity,
                    supplierId: supplier._id,
                    status: "ACTIVE",
                  },
                ],
                { session }
              );
              batchId = newBatch._id;
            }

            await StockMovement.create(
              [
                {
                  tenantId: req.tenantId!,
                  branchId,
                  medicineId: item.medicineId,
                  batchId,
                  movementType: "PURCHASE",
                  quantity: item.quantity,
                  balanceAfter,
                  referenceId: refNo,
                  referenceType: "PURCHASE_ORDER",
                  notes: `Inward stock received from ${supplier.companyName}`,
                  createdBy: req.auth!.id,
                },
              ],
              { session }
            );
          }
        }

        if (data.receiveImmediately) {
          supplier.outstandingBalance = Number((supplier.outstandingBalance + totalAmount).toFixed(2));
          await supplier.save({ session });
        }

        return po;
      });

      res.status(201).json({ success: true, data: created });
    } catch (err) {
      next(err);
    }
  }
);

router.post("/:id/receive", requirePermission("PURCHASES"), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const po = await runInTransaction(async (session) => {
      const purchase = await Purchase.findOne({ _id: req.params.id, tenantId: req.tenantId! }).session(session);
      if (!purchase) throw new AppError("Purchase order not found.", 404, "NOT_FOUND");
      if (purchase.status === "RECEIVED") {
        throw new AppError("Purchase order already received.", 400, "ALREADY_RECEIVED");
      }

      const items = await PurchaseItem.find({ tenantId: req.tenantId!, purchaseId: purchase._id }).session(session);
      for (const item of items) {
        const sellPrice = Number((item.unitPrice * 1.25).toFixed(2));
        const [batch] = await MedicineBatch.create(
          [
            {
              tenantId: req.tenantId!,
              branchId: purchase.branchId,
              medicineId: item.medicineId,
              batchNumber: item.batchNumber,
              manufacturingDate: item.manufacturingDate,
              expiryDate: item.expiryDate,
              purchasePrice: item.unitPrice,
              sellingPrice: sellPrice,
              quantity: item.quantity,
              initialQuantity: item.quantity,
              supplierId: purchase.supplierId,
              status: "ACTIVE",
            },
          ],
          { session }
        );

        await StockMovement.create(
          [
            {
              tenantId: req.tenantId!,
              branchId: purchase.branchId,
              medicineId: item.medicineId,
              batchId: batch._id,
              movementType: "PURCHASE",
              quantity: item.quantity,
              balanceAfter: item.quantity,
              referenceId: purchase.referenceNo,
              referenceType: "PURCHASE_ORDER",
              notes: `Received PO ${purchase.referenceNo}`,
              createdBy: req.auth!.id,
            },
          ],
          { session }
        );
      }

      purchase.status = "RECEIVED";
      purchase.receivedAt = new Date();
      await purchase.save({ session });

      await Supplier.updateOne(
        { _id: purchase.supplierId, tenantId: req.tenantId! },
        { $inc: { outstandingBalance: purchase.totalAmount } },
        { session }
      );

      return purchase;
    });

    res.json({ success: true, data: po });
  } catch (err) {
    next(err);
  }
});

export default router;

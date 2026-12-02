import { Router, Request, Response, NextFunction } from "express";
import { z } from "zod";
import { Medicine, MedicineBatch, StockMovement, Branch } from "../models/index.js";
import { authenticate, requirePermission, requireStaff } from "../middleware/auth.js";
import { validateBody } from "../middleware/errorHandler.js";
import { AppError, runInTransaction } from "../utils/errors.js";

const router = Router();
router.use(authenticate, requireStaff);

const addBatchSchema = z.object({
  medicineId: z.string().min(1),
  branchId: z.string().optional(),
  batchNumber: z.string().min(2),
  manufacturingDate: z.string().optional(),
  expiryDate: z.string(),
  purchasePrice: z.number().min(0),
  sellingPrice: z.number().min(0),
  quantity: z.number().int().min(1),
  supplierId: z.string().optional(),
});

const adjustStockSchema = z.object({
  batchId: z.string().min(1),
  adjustmentQty: z.number().int().refine((n) => n !== 0, "Adjustment cannot be zero"),
  movementType: z.enum(["PURCHASE", "ADJUSTMENT", "EXPIRED", "DAMAGE"]).default("ADJUSTMENT"),
  notes: z.string().min(3),
});

router.get("/batches", requirePermission("INVENTORY"), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const filter: Record<string, unknown> = { tenantId: req.tenantId! };
    if (typeof req.query.branchId === "string" && req.query.branchId) {
      filter.branchId = req.query.branchId;
    }
    if (typeof req.query.medicineId === "string" && req.query.medicineId) {
      filter.medicineId = req.query.medicineId;
    }

    const batches = await MedicineBatch.find(filter)
      .populate("medicineId", "brandName genericName strength dosageForm reorderLevel sku")
      .populate("supplierId", "companyName")
      .populate("branchId", "name code")
      .sort({ expiryDate: 1 }) // FEFO order
      .lean();

    const now = Date.now();
    const data = batches.map((b) => {
      const daysToExpiry = Math.ceil((new Date(b.expiryDate).getTime() - now) / 86400000);
      let expiryStatus: "EXPIRED" | "NEAR_EXPIRY" | "HEALTHY" = "HEALTHY";
      if (daysToExpiry <= 0) expiryStatus = "EXPIRED";
      else if (daysToExpiry <= 30) expiryStatus = "NEAR_EXPIRY";
      return { ...b, daysToExpiry, expiryStatus };
    });

    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

router.get("/summary", requirePermission("INVENTORY"), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const [batches, meds] = await Promise.all([
      MedicineBatch.find({ tenantId: req.tenantId! }).lean(),
      Medicine.find({ tenantId: req.tenantId!, status: "ACTIVE" }).lean(),
    ]);

    const now = Date.now();
    let totalUnits = 0;
    let costValuation = 0;
    let retailValuation = 0;
    let nearExpiryCount = 0;
    let expiredCount = 0;
    const stockByMed = new Map<string, number>();

    for (const b of batches) {
      const days = Math.ceil((new Date(b.expiryDate).getTime() - now) / 86400000);
      if (days <= 0 && b.quantity > 0) expiredCount++;
      else if (days <= 30 && b.quantity > 0) nearExpiryCount++;

      if (days > 0) {
        totalUnits += b.quantity;
        costValuation += b.quantity * b.purchasePrice;
        retailValuation += b.quantity * b.sellingPrice;
        const k = b.medicineId.toString();
        stockByMed.set(k, (stockByMed.get(k) || 0) + b.quantity);
      }
    }

    const lowStockMedicines = meds.filter((m) => (stockByMed.get(m._id.toString()) || 0) <= m.reorderLevel);

    res.json({
      success: true,
      data: {
        totalSKUs: meds.length,
        totalUnits,
        costValuation: Number(costValuation.toFixed(2)),
        retailValuation: Number(retailValuation.toFixed(2)),
        nearExpiryCount,
        expiredCount,
        lowStockCount: lowStockMedicines.length,
        lowStockMedicines,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.post(
  "/batches",
  requirePermission("INVENTORY"),
  validateBody(addBatchSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = req.body;
      const med = await Medicine.findOne({ _id: data.medicineId, tenantId: req.tenantId! });
      if (!med) throw new AppError("Medicine not found.", 404, "MED_NOT_FOUND");

      let branchId = data.branchId || req.auth?.branchId;
      if (!branchId) {
        const b = await Branch.findOne({ tenantId: req.tenantId! });
        branchId = b?._id.toString();
      }
      if (!branchId) throw new AppError("Branch is required.", 400, "NO_BRANCH");

      const expiry = new Date(data.expiryDate);
      const status = expiry <= new Date() ? "EXPIRED" : "ACTIVE";

      const created = await runInTransaction(async (session) => {
        const [batch] = await MedicineBatch.create(
          [
            {
              tenantId: req.tenantId!,
              branchId,
              medicineId: med._id,
              batchNumber: data.batchNumber.toUpperCase(),
              manufacturingDate: data.manufacturingDate ? new Date(data.manufacturingDate) : undefined,
              expiryDate: expiry,
              purchasePrice: data.purchasePrice,
              sellingPrice: data.sellingPrice,
              quantity: data.quantity,
              initialQuantity: data.quantity,
              supplierId: data.supplierId || undefined,
              status,
            },
          ],
          { session }
        );

        await StockMovement.create(
          [
            {
              tenantId: req.tenantId!,
              branchId,
              medicineId: med._id,
              batchId: batch._id,
              movementType: "PURCHASE",
              quantity: data.quantity,
              balanceAfter: data.quantity,
              referenceId: batch.batchNumber,
              referenceType: "BATCH_REGISTRATION",
              notes: `Initial batch registration (${batch.batchNumber})`,
              createdBy: req.auth!.id,
            },
          ],
          { session }
        );

        return batch;
      });

      res.status(201).json({ success: true, data: created });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  "/adjust",
  requirePermission("INVENTORY"),
  validateBody(adjustStockSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { batchId, adjustmentQty, movementType, notes } = req.body;
      const updated = await runInTransaction(async (session) => {
        const batch = await MedicineBatch.findOne({ _id: batchId, tenantId: req.tenantId! }).session(session);
        if (!batch) throw new AppError("Batch not found.", 404, "BATCH_NOT_FOUND");

        const nextQty = batch.quantity + adjustmentQty;
        if (nextQty < 0) {
          throw new AppError(`Adjustment would result in negative stock (${nextQty}).`, 400, "NEGATIVE_STOCK");
        }

        batch.quantity = nextQty;
        if (movementType === "EXPIRED") batch.status = "EXPIRED";
        else if (nextQty === 0) batch.status = "DEPLETED";
        else batch.status = "ACTIVE";
        await batch.save({ session });

        await StockMovement.create(
          [
            {
              tenantId: req.tenantId!,
              branchId: batch.branchId,
              medicineId: batch.medicineId,
              batchId: batch._id,
              movementType,
              quantity: adjustmentQty,
              balanceAfter: nextQty,
              referenceType: "MANUAL_ADJUSTMENT",
              notes,
              createdBy: req.auth!.id,
            },
          ],
          { session }
        );

        return batch;
      });

      res.json({ success: true, data: updated });
    } catch (err) {
      next(err);
    }
  }
);

router.get("/movements", requirePermission("INVENTORY"), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const movements = await StockMovement.find({ tenantId: req.tenantId! })
      .populate("medicineId", "brandName strength")
      .populate("batchId", "batchNumber")
      .populate("createdBy", "name role")
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();
    res.json({ success: true, data: movements });
  } catch (err) {
    next(err);
  }
});

export default router;

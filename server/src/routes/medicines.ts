import { Router, Request, Response, NextFunction } from "express";
import { z } from "zod";
import { Medicine, MedicineBatch, Branch } from "../models/index.js";
import { authenticate, requirePermission, requireStaff } from "../middleware/auth.js";
import { validateBody } from "../middleware/errorHandler.js";
import { AppError, runInTransaction } from "../utils/errors.js";

const router = Router();
router.use(authenticate, requireStaff);

const createMedicineSchema = z.object({
  sku: z.string().min(2).optional(),
  brandName: z.string().min(2),
  genericName: z.string().min(2),
  category: z.string().min(2),
  strength: z.string().min(1),
  dosageForm: z.string().default("Tablet"),
  manufacturer: z.string().min(2),
  barcode: z.string().optional(),
  basePurchasePrice: z.number().min(0),
  baseSellingPrice: z.number().min(0),
  reorderLevel: z.number().int().min(0).default(20),
  requiresPrescription: z.boolean().default(false),
  description: z.string().optional(),
  symptoms: z.string().optional(),
  initialBatch: z
    .object({
      branchId: z.string().optional(),
      batchNumber: z.string().min(2),
      expiryDate: z.string(),
      manufacturingDate: z.string().optional(),
      quantity: z.number().int().min(1),
    })
    .optional(),
});

router.get("/", requirePermission("INVENTORY"), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
    const category = typeof req.query.category === "string" ? req.query.category.trim() : "";

    const filter: Record<string, unknown> = { tenantId: req.tenantId!, status: "ACTIVE" };
    if (category && category !== "ALL") filter.category = category;
    if (search) {
      filter.$or = [
        { brandName: { $regex: search, $options: "i" } },
        { genericName: { $regex: search, $options: "i" } },
        { sku: { $regex: search, $options: "i" } },
        { barcode: { $regex: search, $options: "i" } },
      ];
    }

    const meds = await Medicine.find(filter).sort({ brandName: 1 }).lean();
    const batches = await MedicineBatch.find({ tenantId: req.tenantId! }).lean();

    const stockMap = new Map<string, number>();
    for (const b of batches) {
      if (b.expiryDate > new Date()) {
        const k = b.medicineId.toString();
        stockMap.set(k, (stockMap.get(k) || 0) + b.quantity);
      }
    }

    const data = meds.map((m) => {
      const totalStock = stockMap.get(m._id.toString()) || 0;
      return {
        ...m,
        totalStock,
        isLowStock: totalStock <= m.reorderLevel,
      };
    });

    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

router.post(
  "/",
  requirePermission("INVENTORY"),
  validateBody(createMedicineSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = req.body;
      const sku = (data.sku || `SKU-${Date.now().toString().slice(-6)}`).toUpperCase();

      const created = await runInTransaction(async (session) => {
        const [med] = await Medicine.create(
          [
            {
              tenantId: req.tenantId!,
              sku,
              brandName: data.brandName,
              genericName: data.genericName,
              category: data.category,
              strength: data.strength,
              dosageForm: data.dosageForm,
              manufacturer: data.manufacturer,
              barcode: data.barcode || undefined,
              basePurchasePrice: data.basePurchasePrice,
              baseSellingPrice: data.baseSellingPrice,
              reorderLevel: data.reorderLevel,
              requiresPrescription: data.requiresPrescription,
              description: data.description,
              symptoms: data.symptoms,
            },
          ],
          { session }
        );

        if (data.initialBatch) {
          let branchId = data.initialBatch.branchId || req.auth?.branchId;
          if (!branchId) {
            const mainBranch = await Branch.findOne({ tenantId: req.tenantId! }).session(session);
            branchId = mainBranch?._id.toString();
          }
          if (!branchId) throw new AppError("No branch found for initial batch.", 400, "NO_BRANCH");

          await MedicineBatch.create(
            [
              {
                tenantId: req.tenantId!,
                branchId,
                medicineId: med._id,
                batchNumber: data.initialBatch.batchNumber.toUpperCase(),
                manufacturingDate: data.initialBatch.manufacturingDate
                  ? new Date(data.initialBatch.manufacturingDate)
                  : undefined,
                expiryDate: new Date(data.initialBatch.expiryDate),
                purchasePrice: data.basePurchasePrice,
                sellingPrice: data.baseSellingPrice,
                quantity: data.initialBatch.quantity,
                initialQuantity: data.initialBatch.quantity,
                status: "ACTIVE",
              },
            ],
            { session }
          );
        }

        return med;
      });

      res.status(201).json({ success: true, data: created });
    } catch (err) {
      next(err);
    }
  }
);

router.patch("/:id", requirePermission("INVENTORY"), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const med = await Medicine.findOneAndUpdate(
      { _id: req.params.id, tenantId: req.tenantId! },
      { $set: req.body },
      { new: true, runValidators: true }
    );
    if (!med) throw new AppError("Medicine not found.", 404, "NOT_FOUND");
    res.json({ success: true, data: med });
  } catch (err) {
    next(err);
  }
});

router.delete("/:id", requirePermission("INVENTORY"), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const med = await Medicine.findOneAndUpdate(
      { _id: req.params.id, tenantId: req.tenantId! },
      { $set: { status: "INACTIVE" } },
      { new: true }
    );
    if (!med) throw new AppError("Medicine not found.", 404, "NOT_FOUND");
    res.json({ success: true, message: "Medicine archived." });
  } catch (err) {
    next(err);
  }
});

export default router;

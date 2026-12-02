import { Router, Request, Response, NextFunction } from "express";
import { z } from "zod";
import { Supplier, Purchase } from "../models/index.js";
import { authenticate, requirePermission, requireStaff } from "../middleware/auth.js";
import { validateBody } from "../middleware/errorHandler.js";
import { AppError } from "../utils/errors.js";

const router = Router();
router.use(authenticate, requireStaff);

const supplierSchema = z.object({
  companyName: z.string().min(2),
  contactPerson: z.string().optional().default(""),
  phone: z.string().optional().default(""),
  email: z.string().email().optional().or(z.literal("")),
  address: z.string().optional().default(""),
  city: z.string().optional().default("Lahore"),
  ntn: z.string().optional(),
});

const paymentSchema = z.object({
  amount: z.number().positive(),
  method: z.enum(["BANK_TRANSFER", "CASH", "CHEQUE"]).default("BANK_TRANSFER"),
  reference: z.string().min(2),
  notes: z.string().optional(),
});

router.get("/", requirePermission("SUPPLIERS"), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const suppliers = await Supplier.find({ tenantId: req.tenantId!, status: "ACTIVE" })
      .sort({ companyName: 1 })
      .lean();
    res.json({ success: true, data: suppliers });
  } catch (err) {
    next(err);
  }
});

router.get("/:id", requirePermission("SUPPLIERS"), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const supplier = await Supplier.findOne({ _id: req.params.id, tenantId: req.tenantId! }).lean();
    if (!supplier) throw new AppError("Supplier not found.", 404, "NOT_FOUND");
    const purchases = await Purchase.find({ tenantId: req.tenantId!, supplierId: supplier._id })
      .sort({ createdAt: -1 })
      .lean();
    res.json({ success: true, data: { supplier, purchases } });
  } catch (err) {
    next(err);
  }
});

router.post(
  "/",
  requirePermission("SUPPLIERS"),
  validateBody(supplierSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const created = await Supplier.create({ tenantId: req.tenantId!, ...req.body });
      res.status(201).json({ success: true, data: created });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  "/:id/payments",
  requirePermission("PURCHASES"),
  validateBody(paymentSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const supplier = await Supplier.findOne({ _id: req.params.id, tenantId: req.tenantId! });
      if (!supplier) throw new AppError("Supplier not found.", 404, "NOT_FOUND");

      supplier.paymentHistory.unshift({
        reference: req.body.reference,
        amount: req.body.amount,
        method: req.body.method,
        paidAt: new Date(),
        notes: req.body.notes,
      });
      supplier.outstandingBalance = Math.max(0, Number((supplier.outstandingBalance - req.body.amount).toFixed(2)));
      await supplier.save();

      res.json({ success: true, data: supplier });
    } catch (err) {
      next(err);
    }
  }
);

export default router;

import { Router, Request, Response, NextFunction } from "express";
import { z } from "zod";
import { authenticate, requirePermission, requireStaff } from "../middleware/auth.js";
import { validateBody } from "../middleware/errorHandler.js";
import { getPosCatalog, processPosSale } from "../services/posService.js";
import { Sale, SaleItem, Invoice } from "../models/index.js";

const router = Router();
router.use(authenticate, requireStaff);

const checkoutSchema = z.object({
  branchId: z.string().optional(),
  items: z
    .array(
      z.object({
        medicineId: z.string().min(1),
        batchId: z.string().optional(),
        quantity: z.number().int().positive(),
      })
    )
    .min(1),
  discountPercent: z.number().min(0).max(100).optional().default(0),
  ownerApprovalPassword: z.string().optional(),
  paymentMethod: z.enum(["CASH", "CARD", "EASYPAISA", "JAZZCASH", "BANK_TRANSFER"]).default("CASH"),
  amountTendered: z.number().min(0).optional(),
  customerName: z.string().optional(),
  customerPhone: z.string().optional(),
  rxVerified: z.boolean().optional().default(false),
});

router.get("/catalog", requirePermission("POS"), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const branchId = typeof req.query.branchId === "string" ? req.query.branchId : req.auth?.branchId;
    const data = await getPosCatalog(req.tenantId!, branchId);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

router.post(
  "/checkout",
  requirePermission("POS"),
  validateBody(checkoutSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await processPosSale(req.auth!, req.tenantId!, req.body);
      res.status(201).json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }
);

router.get("/sales", requirePermission("SALES"), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 25)));
    const filter: Record<string, unknown> = { tenantId: req.tenantId! };
    if (typeof req.query.branchId === "string" && req.query.branchId) {
      filter.branchId = req.query.branchId;
    }

    const [sales, total] = await Promise.all([
      Sale.find(filter)
        .populate("cashierId", "name email role")
        .populate("branchId", "name code")
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Sale.countDocuments(filter),
    ]);

    const saleIds = sales.map((s) => s._id);
    const items = await SaleItem.find({ tenantId: req.tenantId!, saleId: { $in: saleIds } }).lean();
    const itemMap = new Map<string, typeof items>();
    for (const it of items) {
      const k = it.saleId.toString();
      if (!itemMap.has(k)) itemMap.set(k, []);
      itemMap.get(k)!.push(it);
    }

    res.json({
      success: true,
      data: sales.map((s) => ({ ...s, items: itemMap.get(s._id.toString()) || [] })),
      pagination: { page, limit, total },
    });
  } catch (err) {
    next(err);
  }
});

router.get("/invoices", requirePermission("SALES"), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
    const filter: Record<string, unknown> = { tenantId: req.tenantId! };
    if (search) {
      filter.$or = [
        { invoiceNumber: { $regex: search, $options: "i" } },
        { customerName: { $regex: search, $options: "i" } },
      ];
    }
    const invoices = await Invoice.find(filter)
      .populate("branchId", "name code address phone")
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();
    res.json({ success: true, data: invoices });
  } catch (err) {
    next(err);
  }
});

export default router;

import { Router, Request, Response, NextFunction } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import {
  User,
  Branch,
  Tenant,
  Pharmacy,
  Customer,
  Notification,
  DEFAULT_ROLE_PERMISSIONS,
  RoleName,
} from "../models/index.js";
import { authenticate, requirePermission, requireStaff } from "../middleware/auth.js";
import { validateBody } from "../middleware/errorHandler.js";
import { AppError } from "../utils/errors.js";

const router = Router();
router.use(authenticate, requireStaff);

const createStaffSchema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  phone: z.string().min(7),
  password: z.string().min(6),
  role: z.enum(["PHARMACY_ADMIN", "PHARMACY_MANAGER", "PHARMACIST", "CASHIER", "INVENTORY_STAFF"]),
  branchId: z.string().min(1),
  permissions: z.array(z.string()).optional(),
});

const createBranchSchema = z.object({
  name: z.string().min(2),
  code: z.string().min(2).max(16),
  address: z.string().min(4),
  city: z.string().min(2),
  phone: z.string().min(7),
  businessHours: z.string().optional(),
});

// Staff directory
router.get("/staff", requirePermission("STAFF"), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const staff = await User.find({ tenantId: req.tenantId! })
      .select("-passwordHash -resetTokenHash")
      .populate("branchId", "name code")
      .sort({ createdAt: -1 })
      .lean();
    res.json({ success: true, data: staff });
  } catch (err) {
    next(err);
  }
});

router.post(
  "/staff",
  requirePermission("STAFF"),
  validateBody(createStaffSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = req.body;
      const exists = await User.findOne({ email: data.email.toLowerCase() });
      if (exists) throw new AppError("Email is already registered.", 409, "EMAIL_EXISTS");

      const branch = await Branch.findOne({ _id: data.branchId, tenantId: req.tenantId! });
      if (!branch) throw new AppError("Branch not found in your pharmacy.", 404, "BRANCH_NOT_FOUND");

      const passwordHash = await bcrypt.hash(data.password, 10);
      const perms = data.permissions?.length
        ? data.permissions
        : DEFAULT_ROLE_PERMISSIONS[data.role as RoleName];

      const user = await User.create({
        tenantId: req.tenantId!,
        branchId: branch._id,
        name: data.name,
        email: data.email.toLowerCase(),
        phone: data.phone,
        passwordHash,
        role: data.role,
        permissions: perms,
        status: "ACTIVE",
      });

      const safe = user.toObject();
      delete (safe as { passwordHash?: string }).passwordHash;
      res.status(201).json({ success: true, data: safe });
    } catch (err) {
      next(err);
    }
  }
);

router.patch("/staff/:id/status", requirePermission("STAFF"), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const status = req.body?.status === "INACTIVE" ? "INACTIVE" : "ACTIVE";
    const user = await User.findOneAndUpdate(
      { _id: req.params.id, tenantId: req.tenantId! },
      { $set: { status } },
      { new: true }
    ).select("-passwordHash");
    if (!user) throw new AppError("Staff member not found.", 404, "NOT_FOUND");
    res.json({ success: true, data: user });
  } catch (err) {
    next(err);
  }
});

// Branches
router.get("/branches", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const branches = await Branch.find({ tenantId: req.tenantId! }).sort({ isMain: -1, name: 1 }).lean();
    res.json({ success: true, data: branches });
  } catch (err) {
    next(err);
  }
});

router.post(
  "/branches",
  requirePermission("SETTINGS"),
  validateBody(createBranchSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const pharmacy = await Pharmacy.findOne({ tenantId: req.tenantId! });
      if (!pharmacy) throw new AppError("Pharmacy profile missing.", 404, "NOT_FOUND");
      const branch = await Branch.create({
        tenantId: req.tenantId!,
        pharmacyId: pharmacy._id,
        ...req.body,
        code: req.body.code.toUpperCase(),
      });
      res.status(201).json({ success: true, data: branch });
    } catch (err) {
      next(err);
    }
  }
);

// Customers directory (tenant-isolated)
router.get("/customers", requirePermission("CUSTOMERS"), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const customers = await Customer.find({ tenantId: req.tenantId! })
      .select("-passwordHash -resetTokenHash -verificationCode")
      .sort({ createdAt: -1 })
      .lean();
    res.json({ success: true, data: customers });
  } catch (err) {
    next(err);
  }
});

// Settings
router.get("/settings", requirePermission("SETTINGS"), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const [tenant, pharmacy] = await Promise.all([
      Tenant.findById(req.tenantId!).lean(),
      Pharmacy.findOne({ tenantId: req.tenantId! }).lean(),
    ]);
    res.json({ success: true, data: { tenant, pharmacy } });
  } catch (err) {
    next(err);
  }
});

router.patch("/settings", requirePermission("SETTINGS"), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { settings, pharmacyUpdates } = req.body;
    if (settings) {
      await Tenant.updateOne({ _id: req.tenantId! }, { $set: { settings } });
    }
    if (pharmacyUpdates) {
      await Pharmacy.updateOne({ tenantId: req.tenantId! }, { $set: pharmacyUpdates });
    }
    const [tenant, pharmacy] = await Promise.all([
      Tenant.findById(req.tenantId!).lean(),
      Pharmacy.findOne({ tenantId: req.tenantId! }).lean(),
    ]);
    res.json({ success: true, data: { tenant, pharmacy } });
  } catch (err) {
    next(err);
  }
});

// Notifications
router.get("/notifications", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const items = await Notification.find({
      tenantId: req.tenantId!,
      recipientType: { $in: ["USER", "OWNER"] },
    })
      .sort({ createdAt: -1 })
      .limit(30)
      .lean();
    res.json({ success: true, data: items });
  } catch (err) {
    next(err);
  }
});

router.patch("/notifications/read-all", async (req: Request, res: Response, next: NextFunction) => {
  try {
    await Notification.updateMany(
      { tenantId: req.tenantId!, recipientType: { $in: ["USER", "OWNER"] }, isRead: false },
      { $set: { isRead: true } }
    );
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

router.patch("/notifications/:id/read", async (req: Request, res: Response, next: NextFunction) => {
  try {
    await Notification.updateOne({ _id: req.params.id, tenantId: req.tenantId! }, { $set: { isRead: true } });
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

export default router;

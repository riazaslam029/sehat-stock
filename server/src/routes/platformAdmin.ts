import { Router, Request, Response, NextFunction } from "express";
import { z } from "zod";
import {
  Tenant,
  Pharmacy,
  Branch,
  User,
  Subscription,
  SubscriptionPlan,
  AuditLog,
  CustomerOrder,
  Sale,
} from "../models/index.js";
import { authenticate, requireSuperAdmin } from "../middleware/auth.js";
import { validateBody } from "../middleware/errorHandler.js";
import { AppError } from "../utils/errors.js";
import { recordAuditLog } from "../services/auditService.js";

const router = Router();
router.use(authenticate, requireSuperAdmin);

const updateStatusSchema = z.object({
  status: z.enum(["TRIAL", "ACTIVE", "SUSPENDED"]),
});

const changePlanSchema = z.object({
  planCode: z.enum(["FREE_TRIAL", "STARTER", "PROFESSIONAL", "ENTERPRISE"]),
  billingCycle: z.enum(["MONTHLY", "ANNUAL"]).default("MONTHLY"),
});

// Platform Super Admin Overview KPIs
router.get("/overview", async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const [tenants, usersCount, subs, ordersCount, salesCount] = await Promise.all([
      Tenant.find().lean(),
      User.countDocuments({ role: { $ne: "PLATFORM_SUPER_ADMIN" } }),
      Subscription.find().populate("planId").lean(),
      CustomerOrder.countDocuments(),
      Sale.countDocuments(),
    ]);

    const activePharmacies = tenants.filter((t) => t.status === "ACTIVE").length;
    const trialPharmacies = tenants.filter((t) => t.status === "TRIAL").length;
    const suspendedPharmacies = tenants.filter((t) => t.status === "SUSPENDED").length;
    const activeSubscriptions = subs.filter((s) => s.status === "ACTIVE").length;
    const trialSubscriptions = subs.filter((s) => s.status === "TRIAL").length;
    const mrrPkr = subs
      .filter((s) => s.status === "ACTIVE")
      .reduce((sum, s) => sum + (s.monthlyRevenuePkr || 0), 0);

    res.json({
      success: true,
      data: {
        totalPharmacies: tenants.length,
        activePharmacies,
        trialPharmacies,
        suspendedPharmacies,
        registeredStaffUsers: usersCount,
        activeSubscriptions,
        trialSubscriptions,
        monthlyRecurringRevenuePkr: mrrPkr,
        totalPosSales: salesCount,
        totalCustomerOrders: ordersCount,
      },
    });
  } catch (err) {
    next(err);
  }
});

// List all pharmacy tenants with branches & subscriptions
router.get("/tenants", async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const [tenants, pharmacies, branches, subs, users] = await Promise.all([
      Tenant.find().sort({ createdAt: -1 }).lean(),
      Pharmacy.find().lean(),
      Branch.find().lean(),
      Subscription.find().populate("planId").lean(),
      User.find({ role: "PHARMACY_OWNER" }).select("tenantId name email phone").lean(),
    ]);

    const data = tenants.map((t) => {
      const tid = t._id.toString();
      return {
        ...t,
        pharmacy: pharmacies.find((p) => p.tenantId.toString() === tid) || null,
        branchCount: branches.filter((b) => b.tenantId.toString() === tid).length,
        subscription: subs.find((s) => s.tenantId.toString() === tid) || null,
        owner: users.find((u) => u.tenantId?.toString() === tid) || null,
      };
    });

    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

router.patch(
  "/tenants/:tenantId/status",
  validateBody(updateStatusSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const tenant = await Tenant.findByIdAndUpdate(
        req.params.tenantId,
        { $set: { status: req.body.status } },
        { new: true }
      );
      if (!tenant) throw new AppError("Tenant not found.", 404, "NOT_FOUND");

      await Subscription.updateOne(
        { tenantId: tenant._id },
        { $set: { status: req.body.status === "SUSPENDED" ? "SUSPENDED" : req.body.status } }
      );

      await recordAuditLog({
        tenantId: tenant._id.toString(),
        actorType: "USER",
        actorId: req.auth!.id,
        actorRole: req.auth!.role,
        action: `TENANT_STATUS_${req.body.status}`,
        resourceType: "Tenant",
        resourceId: tenant._id.toString(),
      });

      res.json({ success: true, data: tenant });
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  "/tenants/:tenantId/subscription",
  validateBody(changePlanSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const plan = await SubscriptionPlan.findOne({ code: req.body.planCode });
      if (!plan) throw new AppError("Plan not found.", 404, "PLAN_NOT_FOUND");

      const monthlyRev =
        req.body.billingCycle === "ANNUAL"
          ? Math.round(plan.annualPricePkr / 12)
          : plan.monthlyPricePkr;

      const sub = await Subscription.findOneAndUpdate(
        { tenantId: req.params.tenantId },
        {
          $set: {
            planId: plan._id,
            planCode: plan.code,
            billingCycle: req.body.billingCycle,
            status: plan.code === "FREE_TRIAL" ? "TRIAL" : "ACTIVE",
            monthlyRevenuePkr: monthlyRev,
            currentPeriodStart: new Date(),
            currentPeriodEnd: new Date(
              Date.now() + (req.body.billingCycle === "ANNUAL" ? 365 : 30) * 86400000
            ),
          },
          $push: {
            billingHistory: {
              invoiceRef: `SUB-${Date.now().toString().slice(-6)}`,
              amountPkr: req.body.billingCycle === "ANNUAL" ? plan.annualPricePkr : plan.monthlyPricePkr,
              billingCycle: req.body.billingCycle,
              status: plan.code === "FREE_TRIAL" ? "DEMO_TRIAL" : "PAID",
              billedAt: new Date(),
              notes: `Plan updated by Super Admin to ${plan.name}`,
            },
          },
        },
        { new: true }
      );
      if (!sub) throw new AppError("Subscription not found.", 404, "NOT_FOUND");

      await Tenant.updateOne(
        { _id: req.params.tenantId },
        { $set: { status: plan.code === "FREE_TRIAL" ? "TRIAL" : "ACTIVE" } }
      );

      res.json({ success: true, data: sub });
    } catch (err) {
      next(err);
    }
  }
);

// Subscription plans CRUD
router.get("/plans", async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const plans = await SubscriptionPlan.find().sort({ monthlyPricePkr: 1 }).lean();
    res.json({ success: true, data: plans });
  } catch (err) {
    next(err);
  }
});

router.patch("/plans/:id", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const plan = await SubscriptionPlan.findByIdAndUpdate(
      req.params.id,
      { $set: req.body },
      { new: true, runValidators: true }
    );
    if (!plan) throw new AppError("Plan not found.", 404, "NOT_FOUND");
    res.json({ success: true, data: plan });
  } catch (err) {
    next(err);
  }
});

// Platform Audit Logs
router.get("/audit-logs", async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const logs = await AuditLog.find().sort({ createdAt: -1 }).limit(100).lean();
    res.json({ success: true, data: logs });
  } catch (err) {
    next(err);
  }
});

export default router;

import { Router, Request, Response, NextFunction } from "express";
import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import { z } from "zod";
import {
  User,
  Customer,
  Tenant,
  Pharmacy,
  Branch,
  Subscription,
  SubscriptionPlan,
  DEFAULT_ROLE_PERMISSIONS,
} from "../models/index.js";
import {
  authenticate,
  setAuthCookie,
  clearAuthCookie,
  signAuthToken,
  AuthContext,
} from "../middleware/auth.js";
import { validateBody } from "../middleware/errorHandler.js";
import { AppError, runInTransaction } from "../utils/errors.js";
import { recordAuditLog } from "../services/auditService.js";

const router = Router();

const staffLoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(4),
});

const registerPharmacySchema = z.object({
  pharmacyName: z.string().min(2).max(120),
  slug: z
    .string()
    .min(2)
    .max(80)
    .regex(/^[a-z0-9-]+$/),
  city: z.string().min(2).default("Lahore"),
  address: z.string().min(5),
  phone: z.string().min(7),
  ownerName: z.string().min(2),
  ownerEmail: z.string().email(),
  password: z.string().min(6),
  planCode: z.enum(["FREE_TRIAL", "STARTER", "PROFESSIONAL", "ENTERPRISE"]).default("FREE_TRIAL"),
});

const customerSignupSchema = z.object({
  pharmacySlug: z.string().min(2),
  name: z.string().min(2),
  email: z.string().email(),
  phone: z.string().min(7),
  password: z.string().min(6),
  whatsappOptIn: z.boolean().optional().default(true),
});

const customerLoginSchema = z.object({
  pharmacySlug: z.string().optional(),
  email: z.string().email(),
  password: z.string().min(4),
});

const forgotPasswordSchema = z.object({
  email: z.string().email(),
  actorType: z.enum(["USER", "CUSTOMER"]).default("CUSTOMER"),
  pharmacySlug: z.string().optional(),
});

const resetPasswordSchema = z.object({
  email: z.string().email(),
  token: z.string().min(6),
  newPassword: z.string().min(6),
  actorType: z.enum(["USER", "CUSTOMER"]).default("CUSTOMER"),
  pharmacySlug: z.string().optional(),
});

// Staff & Super Admin Login
router.post("/login", validateBody(staffLoginSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const email = req.body.email.toLowerCase().trim();
    const user = await User.findOne({ email });
    if (!user) throw new AppError("Invalid email or password.", 401, "INVALID_CREDENTIALS");
    if (user.status !== "ACTIVE") throw new AppError("Account is inactive.", 403, "INACTIVE_ACCOUNT");

    const ok = await bcrypt.compare(req.body.password, user.passwordHash);
    if (!ok) throw new AppError("Invalid email or password.", 401, "INVALID_CREDENTIALS");

    let tenant: any = null;
    if (user.tenantId) {
      tenant = await Tenant.findById(user.tenantId).lean();
      if (!tenant || tenant.status === "SUSPENDED") {
        throw new AppError("Pharmacy tenant is suspended.", 403, "TENANT_SUSPENDED");
      }
    }

    user.lastLoginAt = new Date();
    await user.save();

    const payload: AuthContext = {
      actorType: "USER",
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      role: user.role,
      permissions: user.permissions,
      tenantId: user.tenantId?.toString(),
      branchId: user.branchId?.toString(),
    };

    const token = signAuthToken(payload);
    setAuthCookie(res, token);

    await recordAuditLog({
      tenantId: user.tenantId?.toString(),
      actorType: "USER",
      actorId: user._id.toString(),
      actorRole: user.role,
      action: "STAFF_LOGIN",
      resourceType: "User",
      resourceId: user._id.toString(),
      ipAddress: req.ip,
    });

    res.json({
      success: true,
      token,
      user: payload,
      tenant,
    });
  } catch (err) {
    next(err);
  }
});

// Quick Demo Login (for Academic / Teacher Demo Presets)
router.post("/demo-login", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const roleMap: Record<string, string> = {
      PHARMACY_OWNER: "owner@sehatstock.pk",
      PHARMACIST: "pharmacist@sehatstock.pk",
      CASHIER: "cashier@sehatstock.pk",
      PHARMACY_MANAGER: "manager@sehatstock.pk",
      INVENTORY_STAFF: "inventory@sehatstock.pk",
      PLATFORM_SUPER_ADMIN: "superadmin@sehatstock.pk",
    };
    const role = String(req.body?.role || "PHARMACY_OWNER");
    const email = roleMap[role];
    if (!email) {
      throw new AppError("Unknown demo preset role.", 400, "INVALID_DEMO_ROLE");
    }

    const user = await User.findOne({ email });
    if (!user) throw new AppError("Demo account not seeded yet.", 404, "NOT_FOUND");

    const tenant = user.tenantId ? await Tenant.findById(user.tenantId).lean() : null;
    const payload: AuthContext = {
      actorType: "USER",
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      role: user.role,
      permissions: user.permissions,
      tenantId: user.tenantId?.toString(),
      branchId: user.branchId?.toString(),
    };

    const token = signAuthToken(payload);
    setAuthCookie(res, token);
    res.json({ success: true, token, user: payload, tenant });
  } catch (err) {
    next(err);
  }
});

// Register New Pharmacy Tenant (SaaS Onboarding)
router.post(
  "/register-pharmacy",
  validateBody(registerPharmacySchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = req.body;
      const existingEmail = await User.findOne({ email: data.ownerEmail.toLowerCase() });
      if (existingEmail) {
        throw new AppError("Owner email is already registered.", 409, "EMAIL_EXISTS");
      }

      const existingSlug = await Tenant.findOne({ slug: data.slug.toLowerCase() });
      if (existingSlug) {
        throw new AppError("Pharmacy URL slug is already taken.", 409, "SLUG_EXISTS");
      }

      const plan = await SubscriptionPlan.findOne({ code: data.planCode });
      if (!plan) throw new AppError("Selected subscription plan not found.", 400, "INVALID_PLAN");

      const passwordHash = await bcrypt.hash(data.password, 10);

      const created = await runInTransaction(async (session) => {
        const [tenant] = await Tenant.create(
          [
            {
              name: data.pharmacyName,
              slug: data.slug.toLowerCase(),
              status: data.planCode === "FREE_TRIAL" ? "TRIAL" : "ACTIVE",
            },
          ],
          { session }
        );

        const [pharmacy] = await Pharmacy.create(
          [
            {
              tenantId: tenant._id,
              name: data.pharmacyName,
              slug: data.slug.toLowerCase(),
              email: data.ownerEmail.toLowerCase(),
              phone: data.phone,
              address: data.address,
              city: data.city,
              isPublicStorefrontEnabled: true,
            },
          ],
          { session }
        );

        const [branch] = await Branch.create(
          [
            {
              tenantId: tenant._id,
              pharmacyId: pharmacy._id,
              name: `${data.city} Main Branch`,
              code: "MAIN-01",
              address: data.address,
              city: data.city,
              phone: data.phone,
              isMain: true,
              status: "ACTIVE",
            },
          ],
          { session }
        );

        const [owner] = await User.create(
          [
            {
              tenantId: tenant._id,
              branchId: branch._id,
              name: data.ownerName,
              email: data.ownerEmail.toLowerCase(),
              phone: data.phone,
              passwordHash,
              role: "PHARMACY_OWNER",
              permissions: DEFAULT_ROLE_PERMISSIONS.PHARMACY_OWNER,
              status: "ACTIVE",
            },
          ],
          { session }
        );

        const periodEnd = new Date(Date.now() + (plan.trialDays || 30) * 86400000);
        const [sub] = await Subscription.create(
          [
            {
              tenantId: tenant._id,
              planId: plan._id,
              planCode: plan.code,
              billingCycle: "MONTHLY",
              status: plan.code === "FREE_TRIAL" ? "TRIAL" : "ACTIVE",
              monthlyRevenuePkr: plan.monthlyPricePkr,
              trialEndsAt: plan.code === "FREE_TRIAL" ? periodEnd : undefined,
              currentPeriodStart: new Date(),
              currentPeriodEnd: periodEnd,
              billingHistory: [
                {
                  invoiceRef: `SUB-${Date.now().toString().slice(-6)}`,
                  amountPkr: plan.monthlyPricePkr,
                  billingCycle: "MONTHLY",
                  status: plan.code === "FREE_TRIAL" ? "DEMO_TRIAL" : "PAID",
                  billedAt: new Date(),
                  notes: `Initial ${plan.name} registration (Demo pricing)`,
                },
              ],
            },
          ],
          { session }
        );

        await Tenant.updateOne(
          { _id: tenant._id },
          { $set: { ownerUserId: owner._id, subscriptionId: sub._id } },
          { session }
        );

        return { tenant, pharmacy, branch, owner };
      });

      const payload: AuthContext = {
        actorType: "USER",
        id: created.owner._id.toString(),
        name: created.owner.name,
        email: created.owner.email,
        role: "PHARMACY_OWNER",
        permissions: created.owner.permissions,
        tenantId: created.tenant._id.toString(),
        branchId: created.branch._id.toString(),
      };

      const token = signAuthToken(payload);
      setAuthCookie(res, token);

      res.status(201).json({
        success: true,
        token,
        user: payload,
        tenant: created.tenant,
        pharmacy: created.pharmacy,
        branch: created.branch,
      });
    } catch (err) {
      next(err);
    }
  }
);

// Customer Signup (scoped to selected pharmacy tenant)
router.post(
  "/customer/signup",
  validateBody(customerSignupSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = req.body;
      const pharmacy = await Pharmacy.findOne({ slug: data.pharmacySlug.toLowerCase() });
      if (!pharmacy) throw new AppError("Selected pharmacy storefront was not found.", 404, "PHARMACY_NOT_FOUND");

      const tenant = await Tenant.findById(pharmacy.tenantId);
      if (!tenant || tenant.status === "SUSPENDED") {
        throw new AppError("Pharmacy is currently unavailable.", 403, "TENANT_SUSPENDED");
      }

      const existing = await Customer.findOne({
        tenantId: pharmacy.tenantId,
        email: data.email.toLowerCase(),
      });
      if (existing) {
        throw new AppError("Customer account already exists for this pharmacy.", 409, "EMAIL_EXISTS");
      }

      const branch = await Branch.findOne({ tenantId: pharmacy.tenantId, status: "ACTIVE" }).sort({ isMain: -1 });
      const passwordHash = await bcrypt.hash(data.password, 10);
      const verificationCode = String(Math.floor(100000 + Math.random() * 900000));

      const customer = await Customer.create({
        tenantId: pharmacy.tenantId,
        name: data.name,
        email: data.email.toLowerCase(),
        phone: data.phone,
        passwordHash,
        isVerified: true, // Demo mode auto-verified; verificationCode stored for verification flow
        verificationCode,
        whatsappOptIn: data.whatsappOptIn,
        savedBranchId: branch?._id,
        addresses: [],
      });

      const payload: AuthContext = {
        actorType: "CUSTOMER",
        id: customer._id.toString(),
        name: customer.name,
        email: customer.email,
        role: "CUSTOMER",
        permissions: [],
        tenantId: pharmacy.tenantId.toString(),
        branchId: branch?._id.toString(),
      };

      const token = signAuthToken(payload);
      setAuthCookie(res, token);

      res.status(201).json({
        success: true,
        token,
        user: payload,
        pharmacySlug: pharmacy.slug,
      });
    } catch (err) {
      next(err);
    }
  }
);

// Customer Login
router.post(
  "/customer/login",
  validateBody(customerLoginSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const email = req.body.email.toLowerCase().trim();
      let filter: Record<string, unknown> = { email };
      let pharmacySlug = req.body.pharmacySlug?.toLowerCase();

      if (pharmacySlug) {
        const pharm = await Pharmacy.findOne({ slug: pharmacySlug });
        if (!pharm) throw new AppError("Pharmacy not found.", 404, "PHARMACY_NOT_FOUND");
        filter.tenantId = pharm.tenantId;
      }

      const customer = await Customer.findOne(filter);
      if (!customer) throw new AppError("Invalid customer email or password.", 401, "INVALID_CREDENTIALS");

      const ok = await bcrypt.compare(req.body.password, customer.passwordHash);
      if (!ok) throw new AppError("Invalid customer email or password.", 401, "INVALID_CREDENTIALS");

      const pharm = await Pharmacy.findOne({ tenantId: customer.tenantId }).lean();

      const payload: AuthContext = {
        actorType: "CUSTOMER",
        id: customer._id.toString(),
        name: customer.name,
        email: customer.email,
        role: "CUSTOMER",
        permissions: [],
        tenantId: customer.tenantId.toString(),
        branchId: customer.savedBranchId?.toString(),
      };

      const token = signAuthToken(payload);
      setAuthCookie(res, token);

      res.json({
        success: true,
        token,
        user: payload,
        pharmacySlug: pharm?.slug,
      });
    } catch (err) {
      next(err);
    }
  }
);

// Forgot Password (generates time-limited reset token without leaking PII)
router.post("/forgot-password", validateBody(forgotPasswordSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { email, actorType, pharmacySlug } = req.body;
    const rawToken = crypto.randomBytes(16).toString("hex");
    const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
    const expires = new Date(Date.now() + 30 * 60 * 1000);

    if (actorType === "CUSTOMER") {
      const filter: Record<string, unknown> = { email: email.toLowerCase() };
      if (pharmacySlug) {
        const p = await Pharmacy.findOne({ slug: pharmacySlug.toLowerCase() });
        if (p) filter.tenantId = p.tenantId;
      }
      await Customer.updateOne(filter, { $set: { resetTokenHash: tokenHash, resetTokenExpiresAt: expires } });
    } else {
      await User.updateOne({ email: email.toLowerCase() }, { $set: { resetTokenHash: tokenHash, resetTokenExpiresAt: expires } });
    }

    res.json({
      success: true,
      message: "If an account matches that email, a password reset token has been generated.",
      // Exposed only in non-production for local evaluation/testing
      ...(process.env.NODE_ENV !== "production" ? { devResetToken: rawToken } : {}),
    });
  } catch (err) {
    next(err);
  }
});

router.post("/reset-password", validateBody(resetPasswordSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { email, token, newPassword, actorType, pharmacySlug } = req.body;
    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    const passwordHash = await bcrypt.hash(newPassword, 10);

    if (actorType === "CUSTOMER") {
      const filter: Record<string, unknown> = {
        email: email.toLowerCase(),
        resetTokenHash: tokenHash,
        resetTokenExpiresAt: { $gt: new Date() },
      };
      if (pharmacySlug) {
        const p = await Pharmacy.findOne({ slug: pharmacySlug.toLowerCase() });
        if (p) filter.tenantId = p.tenantId;
      }
      const customer = await Customer.findOne(filter);
      if (!customer) throw new AppError("Invalid or expired reset token.", 400, "INVALID_RESET_TOKEN");
      customer.passwordHash = passwordHash;
      customer.resetTokenHash = undefined;
      customer.resetTokenExpiresAt = undefined;
      await customer.save();
    } else {
      const user = await User.findOne({
        email: email.toLowerCase(),
        resetTokenHash: tokenHash,
        resetTokenExpiresAt: { $gt: new Date() },
      });
      if (!user) throw new AppError("Invalid or expired reset token.", 400, "INVALID_RESET_TOKEN");
      user.passwordHash = passwordHash;
      user.resetTokenHash = undefined;
      user.resetTokenExpiresAt = undefined;
      await user.save();
    }

    res.json({ success: true, message: "Password updated successfully." });
  } catch (err) {
    next(err);
  }
});

router.get("/me", authenticate, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const tenant = req.tenantId ? await Tenant.findById(req.tenantId).lean() : null;
    const pharmacy = req.tenantId ? await Pharmacy.findOne({ tenantId: req.tenantId }).lean() : null;
    res.json({ success: true, user: req.auth, tenant, pharmacy });
  } catch (err) {
    next(err);
  }
});

router.post("/logout", (_req: Request, res: Response) => {
  clearAuthCookie(res);
  res.json({ success: true });
});

export default router;

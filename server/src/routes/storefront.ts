import { Router, Request, Response, NextFunction } from "express";
import { Pharmacy, Tenant, Branch, Medicine, MedicineBatch, SubscriptionPlan } from "../models/index.js";
import { AppError } from "../utils/errors.js";

const router = Router();

// Public subscription plans for Pricing page
router.get("/plans", async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const plans = await SubscriptionPlan.find({ isActive: true }).sort({ monthlyPricePkr: 1 }).lean();
    res.json({ success: true, data: plans });
  } catch (err) {
    next(err);
  }
});

// Public directory of active pharmacy storefronts
router.get("/pharmacies", async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const activeTenants = await Tenant.find({ status: { $in: ["ACTIVE", "TRIAL"] } })
      .select("_id status")
      .lean();
    const activeIds = activeTenants.map((t) => t._id);

    const pharmacies = await Pharmacy.find({
      tenantId: { $in: activeIds },
      isPublicStorefrontEnabled: true,
    })
      .select("name slug tagline city address phone businessHours deliveryFee freeDeliveryThreshold")
      .sort({ name: 1 })
      .lean();

    res.json({ success: true, data: pharmacies });
  } catch (err) {
    next(err);
  }
});

// Public individual pharmacy storefront (strictly omits purchase prices, suppliers, margins)
router.get("/:slug", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const slug = String(req.params.slug).toLowerCase().trim();
    const pharmacy = await Pharmacy.findOne({ slug, isPublicStorefrontEnabled: true })
      .select("tenantId name slug tagline email phone address city businessHours deliveryFee freeDeliveryThreshold")
      .lean();

    if (!pharmacy) throw new AppError("Pharmacy storefront not found.", 404, "STOREFRONT_NOT_FOUND");

    const tenant = await Tenant.findById(pharmacy.tenantId).select("status").lean();
    if (!tenant || tenant.status === "SUSPENDED") {
      throw new AppError("This pharmacy storefront is currently unavailable.", 403, "TENANT_SUSPENDED");
    }

    const branches = await Branch.find({ tenantId: pharmacy.tenantId, status: "ACTIVE" })
      .select("name code address city phone businessHours isMain")
      .sort({ isMain: -1, name: 1 })
      .lean();

    const selectedBranchId =
      typeof req.query.branchId === "string" && req.query.branchId
        ? req.query.branchId
        : branches[0]?._id.toString();

    const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
    const category = typeof req.query.category === "string" ? req.query.category.trim() : "";

    const medFilter: Record<string, unknown> = { tenantId: pharmacy.tenantId, status: "ACTIVE" };
    if (category && category !== "ALL") medFilter.category = category;
    if (search) {
      medFilter.$or = [
        { brandName: { $regex: search, $options: "i" } },
        { genericName: { $regex: search, $options: "i" } },
      ];
    }

    const [meds, validBatches] = await Promise.all([
      Medicine.find(medFilter)
        .select("brandName genericName category strength dosageForm manufacturer baseSellingPrice requiresPrescription description")
        .sort({ brandName: 1 })
        .lean(),
      MedicineBatch.find({
        tenantId: pharmacy.tenantId,
        ...(selectedBranchId ? { branchId: selectedBranchId } : {}),
        quantity: { $gt: 0 },
        expiryDate: { $gt: new Date() },
        status: { $ne: "EXPIRED" },
      })
        .select("medicineId sellingPrice quantity expiryDate")
        .sort({ expiryDate: 1 })
        .lean(),
    ]);

    const stockMap = new Map<string, { qty: number; price?: number }>();
    for (const b of validBatches) {
      const k = b.medicineId.toString();
      const prev = stockMap.get(k);
      if (!prev) {
        stockMap.set(k, { qty: b.quantity, price: b.sellingPrice });
      } else {
        prev.qty += b.quantity;
      }
    }

    const catalog = meds.map((m) => {
      const info = stockMap.get(m._id.toString());
      const availableQty = info?.qty || 0;
      return {
        _id: m._id,
        brandName: m.brandName,
        genericName: m.genericName,
        category: m.category,
        strength: m.strength,
        dosageForm: m.dosageForm,
        manufacturer: m.manufacturer,
        sellingPrice: info?.price ?? m.baseSellingPrice,
        requiresPrescription: m.requiresPrescription,
        description: m.description,
        inStock: availableQty > 0,
        availabilityLabel:
          availableQty === 0 ? "Out of Stock" : availableQty <= 10 ? "Limited Stock" : "In Stock",
      };
    });

    res.json({
      success: true,
      data: {
        pharmacy: {
          name: pharmacy.name,
          slug: pharmacy.slug,
          tagline: pharmacy.tagline,
          email: pharmacy.email,
          phone: pharmacy.phone,
          address: pharmacy.address,
          city: pharmacy.city,
          businessHours: pharmacy.businessHours,
          deliveryFee: pharmacy.deliveryFee,
          freeDeliveryThreshold: pharmacy.freeDeliveryThreshold,
        },
        branches,
        selectedBranchId,
        categories: Array.from(new Set(meds.map((m) => m.category))),
        catalog,
      },
    });
  } catch (err) {
    next(err);
  }
});

export default router;

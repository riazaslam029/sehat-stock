import { Router, Request, Response, NextFunction } from "express";
import { RestockAutomation } from "../models/index.js";
import { authenticate, requirePermission, requireStaff } from "../middleware/auth.js";
import {
  askOperationalAssistant,
  approveRestockDraft,
  isGeminiConfigured,
  runRestockScan,
  semanticMedicineSearch,
} from "../services/aiService.js";
import { AppError } from "../utils/errors.js";

const router = Router();
router.use(authenticate);

// Semantic Medicine Search (available to both staff & authenticated customers with safety filtering)
router.post("/semantic-search", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const query = String(req.body?.query || "");
    const isCustomer = req.auth?.actorType === "CUSTOMER";
    const result = await semanticMedicineSearch(req.tenantId!, query, isCustomer);
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

// Operational Assistant (Staff only)
router.post("/assistant", requireStaff, requirePermission("AI_TOOLS"), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const prompt = String(req.body?.prompt || "");
    const result = await askOperationalAssistant(req.tenantId!, prompt);
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

// Restock Automation List
router.get("/restock", requireStaff, requirePermission("AI_TOOLS"), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const list = await RestockAutomation.find({ tenantId: req.tenantId! })
      .populate("medicineId", "brandName genericName strength basePurchasePrice reorderLevel")
      .populate("supplierId", "companyName")
      .populate("draftPurchaseId", "referenceNo status totalAmount")
      .populate("reviewedBy", "name role")
      .sort({ createdAt: -1 })
      .lean();
    res.json({ success: true, data: list, geminiConfigured: isGeminiConfigured() });
  } catch (err) {
    next(err);
  }
});

// Trigger Restock Scan
router.post("/restock/scan", requireStaff, requirePermission("AI_TOOLS"), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const branchId = typeof req.body?.branchId === "string" ? req.body.branchId : req.auth?.branchId;
    const result = await runRestockScan(req.tenantId!, branchId);
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

// Owner-only Approve Restock PO Draft
router.post("/restock/:id/approve", requireStaff, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await approveRestockDraft(
      req.auth!,
      req.tenantId!,
      String(req.params.id),
      req.body?.approvedQty ? Number(req.body.approvedQty) : undefined,
      req.body?.supplierId
    );
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

router.post("/restock/:id/reject", requireStaff, async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (req.auth!.role !== "PHARMACY_OWNER" && !req.auth!.permissions.includes("PURCHASE_APPROVAL")) {
      throw new AppError("Only Pharmacy Owner can reject restock drafts.", 403, "OWNER_APPROVAL_REQUIRED");
    }
    const wf = await RestockAutomation.findOneAndUpdate(
      { _id: req.params.id, tenantId: req.tenantId! },
      {
        $set: {
          status: "REJECTED",
          reviewedBy: req.auth!.id,
          reviewedAt: new Date(),
          reasoning: req.body?.reason ? `Rejected: ${req.body.reason}` : "Rejected by Owner",
        },
      },
      { new: true }
    );
    if (!wf) throw new AppError("Restock workflow not found.", 404, "NOT_FOUND");
    res.json({ success: true, data: wf });
  } catch (err) {
    next(err);
  }
});

export default router;

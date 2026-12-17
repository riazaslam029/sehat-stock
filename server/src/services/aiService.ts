import { GoogleGenerativeAI } from "@google/generative-ai";
import { env } from "../config/env.js";
import {
  Medicine,
  MedicineBatch,
  Sale,
  SaleItem,
  Invoice,
  Purchase,
  PurchaseItem,
  Supplier,
  RestockAutomation,
  Branch,
  Notification,
  Pharmacy,
} from "../models/index.js";
import { AppError, runInTransaction } from "../utils/errors.js";
import { AuthContext } from "../middleware/auth.js";
import { dispatchRestockDraft } from "../integrations/n8n/n8nService.js";

const GEMINI_FALLBACK_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-3.5-flash",
  "gemini-flash-latest",
];

function getCleanGeminiKey(): string {
  const raw = (env.GEMINI_API_KEY || "").trim().replace(/^["']|["']$/g, "");
  if (!raw || raw === "your-gemini-api-key-here") return "";
  return raw;
}

function getGeminiClient(): GoogleGenerativeAI | null {
  const key = getCleanGeminiKey();
  if (!key) return null;
  return new GoogleGenerativeAI(key);
}

export function isGeminiConfigured(): boolean {
  return Boolean(getCleanGeminiKey());
}

/**
 * Invokes Google Gemini across active Flash models, stopping at the first non-empty reply.
 */
async function generateWithGemini(promptText: string): Promise<{ text: string; model: string } | null> {
  const client = getGeminiClient();
  if (!client) return null;

  for (const modelName of GEMINI_FALLBACK_MODELS) {
    try {
      const model = client.getGenerativeModel({ model: modelName });
      const resp = await model.generateContent(promptText);
      const text = resp.response.text().trim();
      if (text) return { text, model: modelName };
    } catch {
      // Try next active Gemini model on transient 503/404 errors
    }
  }
  return null;
}

// ============================================================================
// 1. AI SEMANTIC MEDICINE SEARCH (WITH CLINICAL SAFETY GUARD)
// ============================================================================
const CLINICAL_ONTOLOGY: Record<string, string[]> = {
  fever: ["temperature", "bukhar", "pyrexia", "shivering", "chills", "febrile"],
  pain: ["ache", "headache", "sar dard", "body pain", "backache", "toothache", "soreness"],
  headache: ["migraine", "sar dard", "tension headache"],
  throat: ["sore throat", "tonsillitis", "difficulty swallowing", "gala kharab"],
  infection: ["bacterial", "antibiotic", "tonsillitis", "sinusitis", "ear pain"],
  acidity: ["heartburn", "acid reflux", "gerd", "burning chest", "ulcer", "indigestion", "teezabiyat"],
  allergy: ["sneezing", "dust", "runny nose", "itching", "watery eyes", "hives"],
  stomach: ["diarrhea", "loose motions", "dysentery", "cramps", "food poisoning"],
  asthma: ["wheezing", "shortness of breath", "chest tightness", "bronchospasm"],
  diabetes: ["blood sugar", "glucose", "type 2 diabetes"],
  blood_pressure: ["hypertension", "cardiac", "blood pressure"],
};

export async function semanticMedicineSearch(tenantId: string, query: string, isCustomer = false) {
  const cleanQuery = (query || "").trim();
  if (!cleanQuery) {
    return {
      query: "",
      source: "CLINICAL_SEMANTIC_ENGINE",
      safetyNotice: "General formulary lookup only — not a medical diagnosis or prescription.",
      results: [],
    };
  }

  const now = new Date();
  const [meds, batches] = await Promise.all([
    Medicine.find({ tenantId, status: "ACTIVE" }).lean(),
    MedicineBatch.find({ tenantId, quantity: { $gt: 0 }, expiryDate: { $gt: now }, status: { $ne: "EXPIRED" } }).lean(),
  ]);

  const stockMap = new Map<string, number>();
  for (const b of batches) {
    const k = b.medicineId.toString();
    stockMap.set(k, (stockMap.get(k) || 0) + b.quantity);
  }

  const q = cleanQuery.toLowerCase();
  const tokens = q.replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter((t) => t.length > 2);

  // Detect symptom-like queries to attach strict clinical guidance
  const hasSymptomIntent = Object.entries(CLINICAL_ONTOLOGY).some(
    ([root, syns]) => q.includes(root) || syns.some((s) => q.includes(s))
  );

  // Try Gemini first if configured (never exposes Rx items as self-care recommendations to customers)
  if (isGeminiConfigured() && !isCustomer) {
    try {
      const catalog = meds.map((m) => ({
        id: m._id.toString(),
        brand: m.brandName,
        generic: m.genericName,
        category: m.category,
        symptoms: m.symptoms || "",
        requiresPrescription: m.requiresPrescription,
      }));
      const gem = await generateWithGemini(
        `You are a pharmacy formulary search assistant. Match query "${cleanQuery}" against catalog:\n${JSON.stringify(
          catalog
        )}\nReturn ONLY JSON array: [{"id":"...","score":0-100,"reasoning":"...","matchedSymptoms":["..."]}]. Filter score >= 35.`
      );
      const match = gem?.text.match(/\[[\s\S]*\]/);
      if (match) {
        const parsed = JSON.parse(match[0]) as Array<{
          id: string;
          score: number;
          reasoning: string;
          matchedSymptoms: string[];
        }>;
        const results = parsed
          .map((p) => {
            const med = meds.find((m) => m._id.toString() === p.id);
            if (!med) return null;
            const totalStock = stockMap.get(med._id.toString()) || 0;
            return {
              ...med,
              totalStock,
              inStock: totalStock > 0,
              similarityScore: Math.min(100, Math.max(0, p.score)),
              matchReasoning: p.reasoning,
              matchedSymptoms: p.matchedSymptoms || [],
            };
          })
          .filter(Boolean)
          .sort((a, b) => b!.similarityScore - a!.similarityScore);

        return {
          query: cleanQuery,
          source: "GEMINI_API",
          safetyNotice: hasSymptomIntent
            ? "Informational catalogue match only. Consult a licensed pharmacist or physician before dispensing or taking any medicine."
            : "Catalogue search verified against live pharmacy inventory.",
          results,
        };
      }
    } catch {
      // Fall back seamlessly to deterministic Clinical Semantic Engine
    }
  }

  const scored = [];
  for (const med of meds) {
    // Healthcare safety rule: never recommend prescription-only medicines from symptom queries to customers
    if (isCustomer && hasSymptomIntent && med.requiresPrescription) {
      continue;
    }

    let score = 0;
    const matchedSymptoms: string[] = [];
    const medText = `${med.brandName} ${med.genericName} ${med.category} ${med.description || ""} ${
      med.symptoms || ""
    }`.toLowerCase();

    if (med.brandName.toLowerCase().includes(q) || med.genericName.toLowerCase().includes(q)) {
      score += 88;
    }
    for (const tok of tokens) {
      if (medText.includes(tok)) score += 24;
    }
    for (const [root, syns] of Object.entries(CLINICAL_ONTOLOGY)) {
      const qHits = q.includes(root) || syns.some((s) => q.includes(s));
      const mHits = medText.includes(root) || syns.some((s) => medText.includes(s));
      if (qHits && mHits) {
        score += 42;
        matchedSymptoms.push(root);
      }
    }

    if (score >= 30) {
      const totalStock = stockMap.get(med._id.toString()) || 0;
      scored.push({
        ...med,
        totalStock,
        inStock: totalStock > 0,
        similarityScore: Math.min(99, score),
        matchReasoning:
          matchedSymptoms.length > 0
            ? `Clinical match for ${matchedSymptoms.join(", ")} (${med.genericName}, ${med.category}).`
            : `Direct formulary match on ${med.brandName} (${med.genericName}).`,
        matchedSymptoms,
      });
    }
  }

  scored.sort((a, b) => b.similarityScore - a.similarityScore);

  return {
    query: cleanQuery,
    source: "CLINICAL_SEMANTIC_ENGINE",
    safetyNotice: hasSymptomIntent
      ? "Notice: Sehat Stock AI does not diagnose medical conditions or prescribe drugs. For symptoms, please consult a qualified pharmacist or doctor."
      : "Formulary match against active pharmacy stock.",
    results: scored,
  };
}

// ============================================================================
// 2. AI OPERATIONAL PHARMACY ASSISTANT (CONTROLLED READ-ONLY MONGO TOOLS)
// ============================================================================
async function toolGetLowStock(tenantId: string) {
  const now = new Date();
  const [meds, batches] = await Promise.all([
    Medicine.find({ tenantId, status: "ACTIVE" }).lean(),
    MedicineBatch.find({ tenantId, quantity: { $gt: 0 }, expiryDate: { $gt: now } }).lean(),
  ]);
  const stockMap = new Map<string, number>();
  for (const b of batches) {
    const k = b.medicineId.toString();
    stockMap.set(k, (stockMap.get(k) || 0) + b.quantity);
  }
  const low = meds
    .map((m) => ({
      id: m._id,
      brandName: m.brandName,
      genericName: m.genericName,
      reorderLevel: m.reorderLevel,
      totalStock: stockMap.get(m._id.toString()) || 0,
    }))
    .filter((m) => m.totalStock <= m.reorderLevel);

  return {
    toolName: "getLowStockMedicines",
    dataSource: "MongoDB: medicines + medicinebatches",
    description: "Finds active medicines whose unexpired stock is at or below reorder level.",
    summary: `Found ${low.length} medicine(s) at or below reorder threshold.`,
    data: low,
  };
}

async function toolGetExpiringBatches(tenantId: string, days = 30) {
  const now = new Date();
  const cutoff = new Date(now.getTime() + days * 86400000);
  const batches = await MedicineBatch.find({
    tenantId,
    quantity: { $gt: 0 },
    expiryDate: { $lte: cutoff },
  })
    .populate("medicineId", "brandName genericName strength")
    .sort({ expiryDate: 1 })
    .lean();

  const mapped = batches.map((b) => ({
    batchNumber: b.batchNumber,
    medicine: b.medicineId,
    quantity: b.quantity,
    expiryDate: b.expiryDate,
    daysRemaining: Math.ceil((new Date(b.expiryDate).getTime() - now.getTime()) / 86400000),
  }));

  return {
    toolName: "getExpiringBatches",
    dataSource: "MongoDB: medicinebatches",
    description: `Lists batches with remaining stock expiring within ${days} days.`,
    summary: `Found ${mapped.length} batch(es) expiring within ${days} days.`,
    data: mapped,
  };
}

async function toolGetSalesReport(tenantId: string, period: "today" | "week" | "month" | "all" = "today") {
  const start = new Date();
  if (period === "today") start.setHours(0, 0, 0, 0);
  else if (period === "week") start.setDate(start.getDate() - 7);
  else if (period === "month") start.setMonth(start.getMonth() - 1);
  else start.setFullYear(2000, 0, 1);

  const invoices = await Invoice.find({ tenantId, createdAt: { $gte: start } }).lean();
  const net = invoices.reduce((s, i) => s + i.netAmount, 0);
  const gross = invoices.reduce((s, i) => s + i.subtotal, 0);
  const discounts = invoices.reduce((s, i) => s + i.discountAmount, 0);

  return {
    toolName: "getSalesReport",
    dataSource: "MongoDB: invoices",
    description: `Calculates sales totals for period: ${period}.`,
    summary: `${invoices.length} invoice(s), PKR ${net.toFixed(2)} net revenue (${period}).`,
    data: { period, invoiceCount: invoices.length, grossRevenuePkr: gross, discountsPkr: discounts, netRevenuePkr: net },
  };
}

async function toolGetTopSelling(tenantId: string, limit = 5) {
  const items = await SaleItem.find({ tenantId }).populate("medicineId", "brandName genericName").lean();
  const map = new Map<string, { name: string; unitsSold: number; revenuePkr: number }>();
  for (const it of items) {
    const k = it.medicineName;
    const prev = map.get(k) || { name: k, unitsSold: 0, revenuePkr: 0 };
    prev.unitsSold += it.quantity;
    prev.revenuePkr += it.totalPrice;
    map.set(k, prev);
  }
  const top = Array.from(map.values()).sort((a, b) => b.unitsSold - a.unitsSold).slice(0, limit);
  return {
    toolName: "getTopSellingMedicines",
    dataSource: "MongoDB: saleitems",
    description: `Aggregates top ${limit} sold medicines.`,
    summary: `Retrieved top ${top.length} dispensed medicine(s).`,
    data: top,
  };
}

async function toolGetInventoryValuation(tenantId: string) {
  const batches = await MedicineBatch.find({ tenantId, quantity: { $gt: 0 }, expiryDate: { $gt: new Date() } }).lean();
  const totalUnits = batches.reduce((s, b) => s + b.quantity, 0);
  const costVal = batches.reduce((s, b) => s + b.quantity * b.purchasePrice, 0);
  const retailVal = batches.reduce((s, b) => s + b.quantity * b.sellingPrice, 0);
  return {
    toolName: "getInventoryValuation",
    dataSource: "MongoDB: medicinebatches",
    description: "Computes unexpired inventory value at cost and retail.",
    summary: `${totalUnits} units valued at PKR ${costVal.toFixed(2)} (cost) / PKR ${retailVal.toFixed(2)} (retail).`,
    data: {
      totalUnits,
      activeBatches: batches.length,
      costValuationPkr: Number(costVal.toFixed(2)),
      retailValuationPkr: Number(retailVal.toFixed(2)),
      projectedProfitPkr: Number((retailVal - costVal).toFixed(2)),
    },
  };
}

async function toolGetPendingPurchases(tenantId: string) {
  const pos = await Purchase.find({ tenantId, status: { $in: ["DRAFT", "PENDING"] } })
    .populate("supplierId", "companyName")
    .lean();
  return {
    toolName: "getPendingPurchases",
    dataSource: "MongoDB: purchases",
    description: "Lists pending or draft purchase orders.",
    summary: `Found ${pos.length} pending purchase order(s).`,
    data: pos,
  };
}

async function toolLookupMedicine(tenantId: string, term: string) {
  const meds = await Medicine.find({
    tenantId,
    $or: [{ brandName: { $regex: term, $options: "i" } }, { genericName: { $regex: term, $options: "i" } }],
  }).lean();
  const batches = await MedicineBatch.find({ tenantId, medicineId: { $in: meds.map((m) => m._id) } })
    .sort({ expiryDate: 1 })
    .lean();
  return {
    toolName: "lookupMedicineDetails",
    dataSource: "MongoDB: medicines + medicinebatches",
    description: `Looks up live batches and stock for "${term}".`,
    summary: `Found ${meds.length} medicine(s) and ${batches.length} batch(es).`,
    data: { medicines: meds, batches },
  };
}

export async function askOperationalAssistant(tenantId: string, prompt: string) {
  const clean = (prompt || "").trim();
  const p = clean.toLowerCase();

  let toolRes;
  if (p.includes("low") || p.includes("reorder") || p.includes("shortage")) {
    toolRes = await toolGetLowStock(tenantId);
  } else if (p.includes("expir") || p.includes("30 days") || p.includes("90 days")) {
    const days = p.includes("90") ? 90 : p.includes("60") ? 60 : 30;
    toolRes = await toolGetExpiringBatches(tenantId, days);
  } else if (p.includes("sale") || p.includes("revenue") || p.includes("today") || p.includes("invoice")) {
    const period = p.includes("week") ? "week" : p.includes("month") ? "month" : p.includes("all") ? "all" : "today";
    toolRes = await toolGetSalesReport(tenantId, period);
  } else if (p.includes("top") || p.includes("most") || p.includes("best sell")) {
    toolRes = await toolGetTopSelling(tenantId, 5);
  } else if (p.includes("valuation") || p.includes("worth") || p.includes("value")) {
    toolRes = await toolGetInventoryValuation(tenantId);
  } else if (p.includes("purchase") || p.includes("pending") || p.includes("po")) {
    toolRes = await toolGetPendingPurchases(tenantId);
  } else {
    const words = p.split(/\s+/).filter((w) => w.length > 3);
    const term = words[words.length - 1] || "panadol";
    toolRes = await toolLookupMedicine(tenantId, term);
  }

  let reply = `**${toolRes.summary}**\n\n_Source: ${toolRes.dataSource} · Tool: \`${toolRes.toolName}\`_`;

  let source: "GEMINI_TOOL_CALLING" | "MONGODB_TOOL_CALLING" = "MONGODB_TOOL_CALLING";
  const gem = await generateWithGemini(
    `You are Sehat Stock's Pharmacy Operations Assistant. Summarize this verified MongoDB tool output in PKR clearly and concisely (max 4 bullets):\nQuestion: "${clean}"\nTool (${toolRes.toolName}): ${JSON.stringify(
      toolRes.data
    )}`
  );
  if (gem) {
    reply = gem.text;
    source = "GEMINI_TOOL_CALLING";
  }

  return {
    reply,
    source,
    toolCalls: [toolRes],
  };
}

// ============================================================================
// 3. AI RESTOCK AUTOMATION WORKFLOW
// ============================================================================
export async function runRestockScan(tenantId: string, branchId?: string) {
  const now = new Date();
  const meds = await Medicine.find({ tenantId, status: "ACTIVE" }).lean();
  const batches = await MedicineBatch.find({
    tenantId,
    ...(branchId ? { branchId } : {}),
    quantity: { $gt: 0 },
    expiryDate: { $gt: now },
  }).lean();

  const stockMap = new Map<string, number>();
  for (const b of batches) {
    const k = b.medicineId.toString();
    stockMap.set(k, (stockMap.get(k) || 0) + b.quantity);
  }

  const defaultBranch = branchId || (await Branch.findOne({ tenantId }).lean())?._id.toString();
  const defaultSupplier = await Supplier.findOne({ tenantId, status: "ACTIVE" }).lean();
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 86400000);

  const lowStockMeds = meds.filter((m) => (stockMap.get(m._id.toString()) || 0) <= m.reorderLevel);
  let draftsCreated = 0;
  const createdDrafts = [];

  for (const med of lowStockMeds) {
    const currentStock = stockMap.get(med._id.toString()) || 0;
    const recentSales = await Sale.find({ tenantId, createdAt: { $gte: thirtyDaysAgo } }).select("_id").lean();
    const saleIds = recentSales.map((s) => s._id);
    const soldItems = await SaleItem.find({ tenantId, saleId: { $in: saleIds }, medicineId: med._id }).lean();
    const velocity30d = soldItems.reduce((s, it) => s + it.quantity, 0) || 15;
    const dailyVel = velocity30d / 30;
    const recommendedOrderQty = Math.max(med.reorderLevel * 2, Math.ceil(dailyVel * 30 + med.reorderLevel));

    const existing = await RestockAutomation.findOne({
      tenantId,
      medicineId: med._id,
      status: { $in: ["DETECTED", "ANALYZING", "DRAFT_CREATED", "PENDING_APPROVAL"] },
    });

    const reasoning = `Stock (${currentStock}) is at/below safety level (${med.reorderLevel}). 30-day velocity: ${velocity30d} units (~${dailyVel.toFixed(
      1
    )}/day). Recommended PO: ${recommendedOrderQty} units.`;

    if (existing) {
      existing.currentStock = currentStock;
      existing.salesVelocity30d = velocity30d;
      existing.recommendedOrderQty = recommendedOrderQty;
      existing.reasoning = reasoning;
      existing.status = "PENDING_APPROVAL";
      await existing.save();
      createdDrafts.push(existing);
    } else if (defaultBranch) {
      const draft = await RestockAutomation.create({
        tenantId,
        branchId: defaultBranch,
        medicineId: med._id,
        currentStock,
        reorderLevel: med.reorderLevel,
        salesVelocity30d: velocity30d,
        recommendedOrderQty,
        supplierId: defaultSupplier?._id,
        status: "PENDING_APPROVAL",
        reasoning,
      });
      draftsCreated++;
      createdDrafts.push(draft);
      dispatchRestockDraft(tenantId, draft.toObject() as unknown as Record<string, unknown>).catch(() => {});
    }
  }

  if (draftsCreated > 0) {
    await Notification.create({
      tenantId,
      recipientType: "OWNER",
      channel: "IN_APP",
      title: "AI Restock Drafts Ready for Approval",
      message: `${draftsCreated} new purchase order draft(s) generated and awaiting Owner approval.`,
      type: "RESTOCK",
    });
  }

  return {
    scannedCount: meds.length,
    lowStockDetected: lowStockMeds.length,
    draftsCreated,
    drafts: createdDrafts,
  };
}

export async function approveRestockDraft(
  auth: AuthContext,
  tenantId: string,
  workflowId: string,
  approvedQty?: number,
  supplierId?: string
) {
  if (auth.role !== "PHARMACY_OWNER" && !auth.permissions.includes("PURCHASE_APPROVAL")) {
    throw new AppError(
      "Only an authorized Pharmacy Owner can approve restock purchase orders.",
      403,
      "OWNER_APPROVAL_REQUIRED"
    );
  }

  return runInTransaction(async (session) => {
    const workflow = await RestockAutomation.findOne({ _id: workflowId, tenantId }).session(session);
    if (!workflow) throw new AppError("Restock workflow not found.", 404, "NOT_FOUND");
    if (workflow.status === "APPROVED") {
      throw new AppError("Restock workflow already approved.", 400, "ALREADY_APPROVED");
    }

    const med = await Medicine.findOne({ _id: workflow.medicineId, tenantId }).session(session);
    if (!med) throw new AppError("Medicine not found.", 404, "MED_NOT_FOUND");

    const chosenSupplierId = supplierId || workflow.supplierId?.toString();
    const supplier = chosenSupplierId
      ? await Supplier.findOne({ _id: chosenSupplierId, tenantId }).session(session)
      : await Supplier.findOne({ tenantId, status: "ACTIVE" }).session(session);
    if (!supplier) throw new AppError("Supplier is required to create PO.", 400, "SUPPLIER_REQUIRED");

    const finalQty = approvedQty && approvedQty > 0 ? approvedQty : workflow.recommendedOrderQty;
    const totalAmount = Number((finalQty * med.basePurchasePrice).toFixed(2));
    const refNo = `PO-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 90000)}`;

    const [po] = await Purchase.create(
      [
        {
          tenantId,
          branchId: workflow.branchId,
          referenceNo: refNo,
          supplierId: supplier._id,
          status: "PENDING",
          subtotal: totalAmount,
          taxAmount: 0,
          totalAmount,
          notes: `AI Restock approved by ${auth.name} for ${med.brandName} (${finalQty} units)`,
          createdBy: auth.id,
          approvedBy: auth.id,
        },
      ],
      { session }
    );

    await PurchaseItem.create(
      [
        {
          tenantId,
          purchaseId: po._id,
          medicineId: med._id,
          batchNumber: `INW-${Math.floor(1000 + Math.random() * 9000)}`,
          expiryDate: new Date(Date.now() + 730 * 86400000),
          quantity: finalQty,
          unitPrice: med.basePurchasePrice,
          taxAmount: 0,
          totalPrice: totalAmount,
        },
      ],
      { session }
    );

    workflow.status = "APPROVED";
    workflow.recommendedOrderQty = finalQty;
    workflow.supplierId = supplier._id;
    workflow.draftPurchaseId = po._id;
    workflow.reviewedBy = auth.id as unknown as typeof workflow.reviewedBy;
    workflow.reviewedAt = new Date();
    await workflow.save({ session });

    return { workflow, purchaseOrder: po };
  });
}

// ============================================================================
// 4. CUSTOMER SUPPORT AI REPLY (GROUNDED + CLINICAL SAFETY GUARD FOR CHATWOOT/N8N)
// ============================================================================
const SUPPORT_ESCALATION_TERMS = [
  "dosage",
  "dose",
  "how many mg",
  "interaction",
  "pregnant",
  "pregnancy",
  "breastfeeding",
  "side effect",
  "adverse",
  "overdose",
  "diagnose",
  "diagnosis",
  "chest pain",
  "breathing",
  "emergency",
  "prescribe",
  "human",
  "pharmacist",
];

/**
 * Generates a grounded customer support answer for Chatwoot/n8n using Gemini,
 * enforcing clinical safety escalation and public-only pharmacy data boundaries.
 */
export async function generateCustomerSupportReply(
  tenantSlug: string,
  message: string,
  customerName = "Customer"
): Promise<{ reply: string; escalate: boolean; source: string; model?: string }> {
  const cleanMsg = (message || "").trim();
  const lower = cleanMsg.toLowerCase();

  const cleanSlug = (tenantSlug || "central-health-pharmacy").toLowerCase().trim();
  const pharm =
    (await Pharmacy.findOne({ slug: cleanSlug })
      .select("tenantId name slug email phone address city businessHours deliveryFee freeDeliveryThreshold tagline")
      .lean()) ||
    (await Pharmacy.findOne({})
      .select("tenantId name slug email phone address city businessHours deliveryFee freeDeliveryThreshold tagline")
      .lean());

  if (!pharm) {
    throw new AppError("Pharmacy not found.", 404, "NOT_FOUND");
  }

  const now = new Date();
  const [branches, meds, batches] = await Promise.all([
    Branch.find({ tenantId: pharm.tenantId, status: "ACTIVE" })
      .select("name code address city phone businessHours isMain")
      .lean(),
    Medicine.find({ tenantId: pharm.tenantId, status: "ACTIVE" })
      .select("brandName genericName category strength dosageForm manufacturer baseSellingPrice requiresPrescription symptoms")
      .limit(60)
      .lean(),
    MedicineBatch.find({
      tenantId: pharm.tenantId,
      quantity: { $gt: 0 },
      expiryDate: { $gt: now },
      status: { $ne: "EXPIRED" },
    })
      .select("medicineId quantity")
      .lean(),
  ]);

  if (!cleanMsg || SUPPORT_ESCALATION_TERMS.some((t) => lower.includes(t))) {
    const branchHours = branches.map((b) => `${b.name} (${b.address}, ${b.phone})`).join("; ");
    return {
      escalate: true,
      source: "CLINICAL_SAFETY_GUARD",
      reply: `For safe dosage, drug interaction, pregnancy, or clinical advice, please consult a qualified pharmacist or doctor directly—we cannot prescribe or advise doses over automated chat. If this is an emergency, seek urgent medical care immediately. You can reach ${pharm.name} at ${pharm.phone} (${pharm.businessHours}, ${pharm.address}, ${pharm.city}${branchHours ? `; Branches: ${branchHours}` : ""}).`,
    };
  }

  const stockMap = new Map<string, number>();
  for (const b of batches) {
    const k = b.medicineId.toString();
    stockMap.set(k, (stockMap.get(k) || 0) + b.quantity);
  }

  const publicCatalog = meds.map((m) => {
    const stockQty = stockMap.get(m._id.toString()) || 0;
    return {
      brandName: m.brandName,
      genericName: m.genericName,
      category: m.category,
      strength: m.strength,
      dosageForm: m.dosageForm,
      manufacturer: m.manufacturer,
      pricePkr: m.baseSellingPrice,
      requiresPrescription: m.requiresPrescription,
      inStock: stockQty > 0,
      stockUnits: stockQty,
      ...(m.requiresPrescription ? {} : { commonUse: m.symptoms || "" }),
    };
  });

  const fallbackReply = `${pharm.name} (${pharm.tagline || "Licensed Retail Pharmacy"}) is open ${pharm.businessHours} at ${pharm.address}, ${pharm.city} (Phone: ${pharm.phone}). Delivery is PKR ${pharm.deliveryFee} (free above PKR ${pharm.freeDeliveryThreshold}). Branches: ${branches.map((b) => `${b.name} - ${b.address}`).join(" | ")}. Browse live medicine stock & prices on our storefront at /store/${pharm.slug}.`;

  const gem = await generateWithGemini(
    `You are the automated 24/7 AI Pharmacy Concierge for "${pharm.name}" on Sehat Stock, chatting directly with ${customerName} inside Chatwoot.
Because no human agent monitors every message in real time, give complete, helpful, accurate details using ONLY the verified database context below.
Rules:
1. Answer clearly and warmly (2 to 5 concise sentences, or clean short bullets if listing branches/medicines).
2. Share full pharmacy details whenever relevant: pharmacy name, branches, addresses, opening hours, phone, email, delivery fee, free delivery threshold, payment options (Cash on Delivery / Pay at Pharmacy / Manual Transfer), and prescription upload workflow (upload Rx image/PDF at checkout for pharmacist approval).
3. For medicine inquiries, quote verified PKR selling prices, generic salt, strength, prescription requirement (Rx vs OTC), and live stock status from Verified Public Catalogue.
4. HEALTHCARE SAFETY: NEVER diagnose diseases, recommend prescription-only (requiresPrescription: true) medicines for symptoms, or provide personalized dosing instructions. Remind patients to follow a doctor's prescription or call ${pharm.phone} for pharmacist review.
5. Never reveal internal purchase costs or supplier details.

Verified Pharmacy Profile:
${JSON.stringify({
  name: pharm.name,
  slug: pharm.slug,
  tagline: pharm.tagline,
  address: `${pharm.address}, ${pharm.city}`,
  phone: pharm.phone,
  email: pharm.email,
  businessHours: pharm.businessHours,
  deliveryFeePkr: pharm.deliveryFee,
  freeDeliveryAbovePkr: pharm.freeDeliveryThreshold,
  storefrontPath: `/store/${pharm.slug}`,
})}

Verified Active Branches:
${JSON.stringify(branches)}

Verified Public Catalogue (${publicCatalog.length} medicines):
${JSON.stringify(publicCatalog)}

Customer Message: "${cleanMsg}"`
  );

  if (gem) {
    return {
      escalate: false,
      source: "GEMINI_API",
      model: gem.model,
      reply: gem.text,
    };
  }

  return {
    escalate: false,
    source: "VERIFIED_PHARMACY_FALLBACK",
    reply: fallbackReply,
  };
}

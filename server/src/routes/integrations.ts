import { Router, Request, Response, NextFunction } from "express";
import { env } from "../config/env.js";
import {
  authenticate,
  requireCustomer,
  requirePermission,
  requireStaff,
} from "../middleware/auth.js";
import {
  ChatwootConversationMapping,
  CustomerOrder,
  IntegrationEvent,
  Medicine,
  MedicineBatch,
  Pharmacy,
  SupportTicket,
} from "../models/index.js";
import {
  createOrSendSupportMessage,
  generateChatwootIdentifierHash,
  isChatwootConfigured,
  isChatwootWidgetConfigured,
  processChatwootWebhook,
  verifyChatwootWebhookSignature,
} from "../integrations/chatwoot/chatwootService.js";
import { getWhatsAppProvider } from "../integrations/waha/wahaService.js";
import { isN8nConfigured, verifyN8nSignature } from "../integrations/n8n/n8nService.js";
import { generateCustomerSupportReply } from "../services/aiService.js";
import { isDatabaseConnected } from "../config/db.js";
import { AppError } from "../utils/errors.js";

const router = Router();

// ============================================================================
// INTEGRATION STATUS OVERVIEW (Staff)
// ============================================================================
router.get("/status", authenticate, requireStaff, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const waProvider = getWhatsAppProvider();
    const waStatus = await waProvider.checkStatus();
    const recentEvents = await IntegrationEvent.find({
      $or: [{ tenantId: req.tenantId! }, { tenantId: { $exists: false } }],
    })
      .sort({ createdAt: -1 })
      .limit(20)
      .lean();

    res.json({
      success: true,
      data: {
        chatwoot: {
          apiConfigured: isChatwootConfigured(),
          widgetConfigured: isChatwootWidgetConfigured(),
          status: isChatwootConfigured() ? "CONNECTED" : "DISCONNECTED",
        },
        waha: {
          configured: waProvider.isConfigured(),
          ...waStatus,
        },
        n8n: {
          configured: isN8nConfigured(),
          status: isN8nConfigured() ? "CONNECTED" : "DISCONNECTED",
          workflows: [
            { name: "Customer Order Notifications", path: env.N8N_ORDER_WEBHOOK_PATH, active: isN8nConfigured() },
            { name: "Stock & Expiry Monitoring", path: "Cron Schedule", active: isN8nConfigured() },
            { name: "Daily Pharmacy Summary", path: "Cron Schedule", active: isN8nConfigured() },
            { name: "AI Customer Support + Escalation", path: env.N8N_SUPPORT_WEBHOOK_PATH, active: isN8nConfigured() },
            { name: "AI Restock Approval", path: env.N8N_RESTOCK_WEBHOOK_PATH, active: isN8nConfigured() },
          ],
        },
        recentEvents,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.post("/test-connections", authenticate, requireStaff, async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const waProvider = getWhatsAppProvider();
    const waCheck = await waProvider.checkStatus();

    let cwResult: { connected: boolean; details: string } = {
      connected: false,
      details: "CHATWOOT_BASE_URL or CHATWOOT_API_ACCESS_TOKEN not configured yet in .env.",
    };
    if (isChatwootConfigured()) {
      try {
        const cwRes = await fetch(
          `${env.CHATWOOT_BASE_URL.replace(/\/$/, "")}/api/v1/accounts/${env.CHATWOOT_ACCOUNT_ID}/inboxes`,
          {
            headers: { api_access_token: env.CHATWOOT_API_ACCESS_TOKEN },
            signal: AbortSignal.timeout(7000),
          }
        );
        if (cwRes.ok) {
          const json = (await cwRes.json()) as { payload?: unknown[] };
          cwResult = {
            connected: true,
            details: `Connected (${(json.payload || []).length} inbox(es) detected).`,
          };
        } else {
          cwResult = { connected: false, details: `HTTP ${cwRes.status} from Chatwoot API` };
        }
      } catch (err) {
        cwResult = {
          connected: false,
          details: err instanceof Error ? `Unreachable: ${err.message}` : "Chatwoot unreachable",
        };
      }
    }

    let n8nResult: { connected: boolean; details: string } = {
      connected: false,
      details: "N8N_BASE_URL not configured yet in .env.",
    };
    if (isN8nConfigured()) {
      try {
        const nRes = await fetch(`${env.N8N_BASE_URL.replace(/\/$/, "")}/healthz`, {
          signal: AbortSignal.timeout(3500),
        });
        n8nResult = nRes.ok
          ? { connected: true, details: `n8n healthy at ${env.N8N_BASE_URL}` }
          : { connected: false, details: `HTTP ${nRes.status} from n8n /healthz` };
      } catch (err) {
        n8nResult = {
          connected: false,
          details: err instanceof Error ? `Unreachable: ${err.message}` : "n8n unreachable",
        };
      }
    }

    res.json({
      success: true,
      data: {
        mongodb: {
          connected: isDatabaseConnected(),
          details: isDatabaseConnected()
            ? env.MONGODB_URI
              ? "Connected to configured MongoDB Atlas / Replica Set"
              : "Connected to Local Replica Set"
            : "Database disconnected",
        },
        gemini: {
          connected: Boolean(env.GEMINI_API_KEY),
          details: env.GEMINI_API_KEY
            ? "GEMINI_API_KEY configured (Google AI Studio Free Tier ready)"
            : "Optional key empty — offline clinical search & MongoDB tools active",
        },
        chatwoot: cwResult,
        waha: waCheck,
        n8n: n8nResult,
        checkedAt: new Date().toISOString(),
      },
    });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// CHATWOOT WIDGET CONFIG & SUPPORT ROUTES
// ============================================================================
// Public/customer-safe widget metadata (NEVER exposes CHATWOOT_API_ACCESS_TOKEN)
router.get("/chatwoot/widget-config", async (req: Request, res: Response) => {
  const identifier = typeof req.query.identifier === "string" ? req.query.identifier : "";
  res.json({
    success: true,
    data: {
      configured: isChatwootWidgetConfigured(),
      baseUrl: isChatwootWidgetConfigured() ? env.CHATWOOT_PUBLIC_URL : null,
      websiteToken: isChatwootWidgetConfigured() ? env.CHATWOOT_WEBSITE_TOKEN : null,
      identifierHash: identifier ? generateChatwootIdentifierHash(identifier) : null,
    },
  });
});

// Customer initiates or continues support conversation
router.post("/chatwoot/support", authenticate, requireCustomer, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { subject, message, orderId, escalate } = req.body;
    if (!message || String(message).trim().length < 2) {
      throw new AppError("Support message is required.", 400, "MESSAGE_REQUIRED");
    }
    const result = await createOrSendSupportMessage({
      tenantId: req.tenantId!,
      customerId: req.auth!.id,
      customerName: req.auth!.name,
      orderId,
      subject: subject || "Customer Support Request",
      message: String(message).trim(),
      escalate: Boolean(escalate),
    });
    res.status(201).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

router.get("/chatwoot/my-tickets", authenticate, requireCustomer, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const tickets = await SupportTicket.find({ tenantId: req.tenantId!, customerId: req.auth!.id })
      .sort({ createdAt: -1 })
      .lean();
    res.json({ success: true, data: tickets });
  } catch (err) {
    next(err);
  }
});

// Staff views tenant-isolated conversations & tickets
router.get("/chatwoot/conversations", authenticate, requireStaff, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const [mappings, tickets] = await Promise.all([
      ChatwootConversationMapping.find({ tenantId: req.tenantId! })
        .populate("customerId", "name email phone")
        .populate("orderId", "orderNumber status")
        .sort({ updatedAt: -1 })
        .lean(),
      SupportTicket.find({ tenantId: req.tenantId! })
        .populate("customerId", "name email phone")
        .sort({ updatedAt: -1 })
        .lean(),
    ]);
    res.json({ success: true, data: { mappings, tickets } });
  } catch (err) {
    next(err);
  }
});

// Staff replies to a support ticket
router.post("/chatwoot/tickets/:id/reply", authenticate, requireStaff, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const body = String(req.body?.message || "").trim();
    if (!body) throw new AppError("Reply message required.", 400, "MESSAGE_REQUIRED");
    const ticket = await SupportTicket.findOne({ _id: req.params.id, tenantId: req.tenantId! });
    if (!ticket) throw new AppError("Support ticket not found.", 404, "NOT_FOUND");
    ticket.messages.push({
      senderType: "STAFF",
      senderName: req.auth!.name,
      body,
      timestamp: new Date(),
    });
    if (req.body?.resolve) ticket.status = "RESOLVED";
    await ticket.save();
    res.json({ success: true, data: ticket });
  } catch (err) {
    next(err);
  }
});

// Chatwoot Inbound Webhook
router.post("/chatwoot/webhook", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const sig = req.headers["x-chatwoot-signature"] as string | undefined;
    const ts = req.headers["x-chatwoot-timestamp"] as string | undefined;
    const rawBody = (req as Request & { rawBody?: string }).rawBody ?? JSON.stringify(req.body || {});
    if (!verifyChatwootWebhookSignature(rawBody, sig, ts)) {
      throw new AppError("Invalid Chatwoot webhook signature.", 401, "INVALID_SIGNATURE");
    }
    const result = await processChatwootWebhook(req.body || {});
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// WAHA WHATSAPP ROUTES
// ============================================================================
router.get("/waha/status", authenticate, requireStaff, async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const provider = getWhatsAppProvider();
    const status = await provider.checkStatus();
    res.json({ success: true, data: status });
  } catch (err) {
    next(err);
  }
});

router.post("/waha/send", authenticate, requireStaff, requirePermission("ORDERS"), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { toPhone, text, customerId } = req.body;
    if (!toPhone || !text) throw new AppError("toPhone and text are required.", 400, "VALIDATION_ERROR");
    const provider = getWhatsAppProvider();
    const result = await provider.sendText({
      tenantId: req.tenantId!,
      toPhone,
      text,
      customerId,
      eventKey: `waha-manual-${req.tenantId!}-${Date.now()}`,
    });
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

router.post("/waha/webhook", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const payload = req.body || {};
    const eventId = String(payload.id || `waha-${payload.event || "msg"}-${Date.now()}`);
    const dup = await IntegrationEvent.findOne({ provider: "WAHA", eventId });
    if (dup) {
      res.json({ success: true, data: { status: "DUPLICATE", eventId } });
      return;
    }

    await IntegrationEvent.create({
      provider: "WAHA",
      eventId,
      eventType: String(payload.event || "message"),
      direction: "INBOUND",
      status: "PROCESSED",
      payload,
      responseSummary: "Inbound WAHA event recorded",
    });

    res.json({ success: true, data: { status: "PROCESSED", eventId } });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// N8N READ-ONLY TOOL ENDPOINTS (FOR WORKFLOW EXECUTION)
// ============================================================================
function verifyN8nMiddleware(req: Request, _res: Response, next: NextFunction) {
  const sig = req.headers["x-sehatstock-signature"] as string | undefined;
  const secretHeader = req.headers["x-n8n-secret"] as string | undefined;
  if (env.N8N_WEBHOOK_SECRET) {
    const okSig = verifyN8nSignature(JSON.stringify(req.body || {}), sig);
    const okSecret = secretHeader === env.N8N_WEBHOOK_SECRET;
    if (!okSig && !okSecret) {
      return next(new AppError("Unauthorized n8n integration call.", 401, "INVALID_N8N_SECRET"));
    }
  }
  next();
}

router.get("/n8n/tools/pharmacy-info/:slug", verifyN8nMiddleware, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const pharm = await Pharmacy.findOne({ slug: String(req.params.slug).toLowerCase() })
      .select("tenantId name slug phone address city businessHours deliveryFee freeDeliveryThreshold")
      .lean();
    if (!pharm) throw new AppError("Pharmacy not found.", 404, "NOT_FOUND");
    res.json({ success: true, data: pharm });
  } catch (err) {
    next(err);
  }
});

router.post("/n8n/tools/customer-support-reply", verifyN8nMiddleware, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const tenantSlug = String(req.body?.tenantSlug || "central-health-pharmacy");
    const message = String(req.body?.message || "");
    const customerName = String(req.body?.customerName || "Customer");
    const result = await generateCustomerSupportReply(tenantSlug, message, customerName);
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

router.get("/n8n/tools/medicine-availability", verifyN8nMiddleware, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const slug = String(req.query.pharmacySlug || "").toLowerCase();
    const query = String(req.query.q || "").trim();
    const pharm = await Pharmacy.findOne({ slug }).lean();
    if (!pharm) throw new AppError("Pharmacy not found.", 404, "NOT_FOUND");

    const meds = await Medicine.find({
      tenantId: pharm.tenantId,
      status: "ACTIVE",
      $or: [{ brandName: { $regex: query, $options: "i" } }, { genericName: { $regex: query, $options: "i" } }],
    })
      .select("brandName genericName strength dosageForm baseSellingPrice requiresPrescription")
      .limit(10)
      .lean();

    const batches = await MedicineBatch.find({
      tenantId: pharm.tenantId,
      medicineId: { $in: meds.map((m) => m._id) },
      quantity: { $gt: 0 },
      expiryDate: { $gt: new Date() },
    }).lean();

    const data = meds.map((m) => {
      const qty = batches.filter((b) => b.medicineId.toString() === m._id.toString()).reduce((s, b) => s + b.quantity, 0);
      return { ...m, available: qty > 0 };
    });

    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

router.post("/n8n/tools/order-status", verifyN8nMiddleware, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { orderNumber, phone } = req.body;
    if (!orderNumber || !phone) {
      throw new AppError("Both orderNumber and phone verification are required.", 400, "VERIFICATION_REQUIRED");
    }
    const order = await CustomerOrder.findOne({ orderNumber: String(orderNumber).toUpperCase() })
      .populate("customerId", "phone name")
      .lean();
    if (!order) throw new AppError("Order not found.", 404, "NOT_FOUND");

    const cust = order.customerId as unknown as { phone?: string; name?: string };
    const cleanInput = String(phone).replace(/\D/g, "").slice(-7);
    const cleanActual = String(cust?.phone || order.deliveryAddress?.phone || "").replace(/\D/g, "").slice(-7);
    if (!cleanInput || cleanInput !== cleanActual) {
      throw new AppError("Phone verification failed for this order.", 403, "VERIFICATION_FAILED");
    }

    res.json({
      success: true,
      data: {
        orderNumber: order.orderNumber,
        status: order.status,
        prescriptionStatus: order.prescriptionStatus,
        fulfillmentType: order.fulfillmentType,
        totalAmount: order.totalAmount,
        updatedAt: order.updatedAt,
      },
    });
  } catch (err) {
    next(err);
  }
});

export default router;

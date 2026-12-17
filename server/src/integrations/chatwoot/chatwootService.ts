import crypto from "node:crypto";
import { env } from "../../config/env.js";
import {
  ChatwootContactMapping,
  ChatwootConversationMapping,
  Customer,
  IntegrationEvent,
  Pharmacy,
  SupportTicket,
} from "../../models/index.js";

export function isChatwootConfigured(): boolean {
  return Boolean(env.CHATWOOT_BASE_URL && env.CHATWOOT_API_ACCESS_TOKEN);
}

export function isChatwootWidgetConfigured(): boolean {
  return Boolean(env.CHATWOOT_BASE_URL && env.CHATWOOT_WEBSITE_TOKEN);
}

export function generateChatwootIdentifierHash(identifier: string): string | null {
  if (!env.CHATWOOT_HMAC_TOKEN) return null;
  return crypto.createHmac("sha256", env.CHATWOOT_HMAC_TOKEN).update(identifier).digest("hex");
}

export function verifyChatwootWebhookSignature(
  rawBody: string,
  signatureHeader?: string,
  timestampHeader?: string
): boolean {
  if (!env.CHATWOOT_WEBHOOK_SECRET) return true; // Local dev without webhook secret
  if (!signatureHeader) return false;
  const payloadsToCheck = timestampHeader ? [`${timestampHeader}.${rawBody}`, rawBody] : [rawBody];
  return payloadsToCheck.some((payload) => {
    const expected = crypto
      .createHmac("sha256", env.CHATWOOT_WEBHOOK_SECRET)
      .update(payload)
      .digest("hex");
    return signatureHeader === expected || signatureHeader === `sha256=${expected}`;
  });
}

const MEDICAL_ESCALATION_KEYWORDS = [
  "dosage",
  "dose",
  "how many mg",
  "interaction",
  "pregnant",
  "pregnancy",
  "breastfeeding",
  "side effect",
  "adverse",
  "allergic reaction",
  "rash",
  "overdose",
  "diagnose",
  "diagnosis",
  "chest pain",
  "difficulty breathing",
  "human",
  "agent",
  "pharmacist",
];

export function detectMedicalOrHumanEscalation(message: string): { escalate: boolean; reason?: string; isEmergency?: boolean } {
  const lower = (message || "").toLowerCase();
  if (lower.includes("overdose") || lower.includes("difficulty breathing") || lower.includes("chest pain")) {
    return {
      escalate: true,
      isEmergency: true,
      reason: "Potential medical emergency reported — advise urgent emergency care & escalate to pharmacist.",
    };
  }
  const hit = MEDICAL_ESCALATION_KEYWORDS.find((kw) => lower.includes(kw));
  if (hit) {
    return {
      escalate: true,
      isEmergency: false,
      reason: `Escalated to licensed pharmacist/human agent (matched: "${hit}").`,
    };
  }
  return { escalate: false };
}

async function chatwootRequest(path: string, method: "GET" | "POST", body?: unknown) {
  const url = `${env.CHATWOOT_BASE_URL.replace(/\/$/, "")}/api/v1/accounts/${env.CHATWOOT_ACCOUNT_ID}${path}`;
  const res = await fetch(url, {
    method,
    headers: {
      "Content-Type": "application/json",
      api_access_token: env.CHATWOOT_API_ACCESS_TOKEN,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Chatwoot API ${res.status}: ${text}`);
  }
  return res.json();
}

export async function ensureChatwootContact(tenantId: string, customerId: string) {
  const existing = await ChatwootContactMapping.findOne({ tenantId, customerId });
  if (existing) return existing;

  const customer = await Customer.findOne({ _id: customerId, tenantId }).lean();
  if (!customer) throw new Error("Customer not found for Chatwoot contact mapping.");

  const identifier = `sehatstock:${tenantId}:${customerId}`;
  if (!isChatwootConfigured()) {
    return null;
  }

  const created = (await chatwootRequest("/contacts", "POST", {
    inbox_id: Number(env.CHATWOOT_INBOX_ID),
    name: customer.name,
    email: customer.email,
    phone_number: customer.phone,
    identifier,
    custom_attributes: { tenantId, customerId },
  })) as { payload?: { contact?: { id?: number } } };

  const contactId = String(created?.payload?.contact?.id || "");
  if (!contactId) throw new Error("Chatwoot did not return contact ID.");

  return ChatwootContactMapping.create({
    tenantId,
    customerId,
    chatwootAccountId: env.CHATWOOT_ACCOUNT_ID,
    chatwootContactId: contactId,
    identifier,
    phone: customer.phone,
    email: customer.email,
  });
}

export async function createOrSendSupportMessage(params: {
  tenantId: string;
  customerId: string;
  customerName: string;
  orderId?: string;
  subject: string;
  message: string;
  escalate?: boolean;
}) {
  const esc = detectMedicalOrHumanEscalation(params.message);
  const shouldEscalate = Boolean(params.escalate || esc.escalate);

  let chatwootConversationId: string | undefined;
  let chatwootSyncStatus = "DISCONNECTED_LOCAL_TICKET_ONLY";

  if (isChatwootConfigured()) {
    try {
      const contact = await ensureChatwootContact(params.tenantId, params.customerId);
      const pharm = await Pharmacy.findOne({ tenantId: params.tenantId }).lean();
      const inboxId = pharm?.chatwootInboxId || env.CHATWOOT_INBOX_ID;

      const conv = (await chatwootRequest("/conversations", "POST", {
        source_id: contact?.identifier,
        inbox_id: Number(inboxId),
        contact_id: Number(contact?.chatwootContactId),
        additional_attributes: {
          tenantId: params.tenantId,
          orderId: params.orderId || null,
          pharmacyName: pharm?.name,
        },
      })) as { id?: number };

      if (conv?.id) {
        chatwootConversationId = String(conv.id);
        await chatwootRequest(`/conversations/${conv.id}/messages`, "POST", {
          content: params.message,
          message_type: "incoming",
        });

        await ChatwootConversationMapping.findOneAndUpdate(
          { tenantId: params.tenantId, chatwootConversationId },
          {
            $set: {
              tenantId: params.tenantId,
              customerId: params.customerId,
              orderId: params.orderId || undefined,
              chatwootConversationId,
              chatwootInboxId: String(inboxId),
              channel: "WEB",
              status: shouldEscalate ? "ESCALATED" : "OPEN",
              escalatedToHuman: shouldEscalate,
              escalationReason: esc.reason,
              lastMessagePreview: params.message.slice(0, 140),
              lastMessageAt: new Date(),
            },
          },
          { upsert: true }
        );
        chatwootSyncStatus = "SYNCED_TO_CHATWOOT";
      }
    } catch (err) {
      await IntegrationEvent.create({
        tenantId: params.tenantId,
        provider: "CHATWOOT",
        eventId: `cw-err-${Date.now()}`,
        eventType: "send_message",
        direction: "OUTBOUND",
        status: "FAILED",
        errorMessage: err instanceof Error ? err.message : "Chatwoot request failed",
      });
    }
  }

  const ticket = await SupportTicket.create({
    tenantId: params.tenantId,
    customerId: params.customerId,
    orderId: params.orderId || undefined,
    subject: params.subject,
    priority: esc.isEmergency ? "URGENT" : shouldEscalate ? "HIGH" : "MEDIUM",
    status: shouldEscalate ? "ESCALATED" : "OPEN",
    chatwootConversationId,
    messages: [
      {
        senderType: "CUSTOMER",
        senderName: params.customerName,
        body: params.message,
        timestamp: new Date(),
      },
      ...(esc.isEmergency
        ? [
            {
              senderType: "SYSTEM" as unknown as "AI",
              senderName: "Sehat Stock Safety Guard",
              body: "If this is a medical emergency (overdose, breathing difficulty, chest pain), please seek urgent emergency medical care immediately or call Rescue 1122.",
              timestamp: new Date(),
            },
          ]
        : []),
    ],
  });

  return { ticket, chatwootSyncStatus, escalated: shouldEscalate, escalationReason: esc.reason };
}

export async function processChatwootWebhook(payload: Record<string, any>) {
  const eventType = String(payload.event || "unknown");
  const eventId = String(payload.id || `${eventType}-${payload.conversation?.id || "0"}-${payload.created_at || Date.now()}`);

  const duplicate = await IntegrationEvent.findOne({ provider: "CHATWOOT", eventId });
  if (duplicate) {
    return { status: "DUPLICATE", eventId };
  }

  const tenantId =
    payload.conversation?.additional_attributes?.tenantId ||
    payload.sender?.custom_attributes?.tenantId ||
    undefined;

  const convId = payload.conversation?.id ? String(payload.conversation.id) : undefined;
  const content = String(payload.content || "");
  const esc = detectMedicalOrHumanEscalation(content);

  if (convId && tenantId) {
    await ChatwootConversationMapping.findOneAndUpdate(
      { tenantId, chatwootConversationId: convId },
      {
        $set: {
          tenantId,
          chatwootConversationId: convId,
          chatwootInboxId: String(payload.inbox?.id || env.CHATWOOT_INBOX_ID),
          channel: payload.inbox?.channel_type?.includes("Whatsapp") ? "WHATSAPP" : "WEB",
          status: esc.escalate ? "ESCALATED" : payload.conversation?.status === "resolved" ? "RESOLVED" : "OPEN",
          escalatedToHuman: esc.escalate,
          escalationReason: esc.reason,
          lastMessagePreview: content.slice(0, 140),
          lastMessageAt: new Date(),
        },
      },
      { upsert: true }
    );
  }

  await IntegrationEvent.create({
    tenantId,
    provider: "CHATWOOT",
    eventId,
    eventType,
    direction: "INBOUND",
    status: "PROCESSED",
    payload,
    responseSummary: esc.escalate ? `Escalated: ${esc.reason}` : `Processed ${eventType}`,
  });

  return { status: "PROCESSED", eventId, eventType, escalated: esc.escalate, escalationReason: esc.reason };
}

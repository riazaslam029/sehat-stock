import { env } from "../../config/env.js";
import { Customer, IntegrationEvent } from "../../models/index.js";

export interface WhatsAppMessageInput {
  tenantId: string;
  toPhone: string;
  text: string;
  eventKey: string;
  customerId?: string;
}

export interface WhatsAppProvider {
  name: "waha" | "meta";
  isConfigured(): boolean;
  sendText(input: WhatsAppMessageInput): Promise<{ sent: boolean; provider: string; externalId?: string; reason?: string }>;
  checkStatus(): Promise<{ connected: boolean; provider: string; details: string }>;
}

export function normalizePkChatId(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  const normalized = digits.startsWith("0") ? `92${digits.slice(1)}` : digits;
  return `${normalized}@c.us`;
}

class WahaProvider implements WhatsAppProvider {
  name = "waha" as const;

  isConfigured(): boolean {
    return Boolean(env.WAHA_BASE_URL);
  }

  async checkStatus() {
    if (!this.isConfigured()) {
      return { connected: false, provider: "WAHA", details: "WAHA_BASE_URL is not configured (optional in local dev)." };
    }
    try {
      const res = await fetch(`${env.WAHA_BASE_URL.replace(/\/$/, "")}/api/sessions/${env.WAHA_SESSION}`, {
        headers: env.WAHA_API_KEY ? { "X-Api-Key": env.WAHA_API_KEY } : {},
      });
      if (!res.ok) return { connected: false, provider: "WAHA", details: `HTTP ${res.status}` };
      const data = (await res.json()) as { status?: string };
      return {
        connected: data.status === "WORKING",
        provider: "WAHA",
        details: `Session ${env.WAHA_SESSION}: ${data.status || "UNKNOWN"}`,
      };
    } catch (err) {
      return { connected: false, provider: "WAHA", details: err instanceof Error ? err.message : "Unreachable" };
    }
  }

  async sendText(input: WhatsAppMessageInput) {
    // Idempotency guard: prevent duplicate WhatsApp messages
    const existing = await IntegrationEvent.findOne({ provider: "WAHA", eventId: input.eventKey });
    if (existing) {
      return { sent: false, provider: "WAHA", reason: "DUPLICATE_EVENT_SKIPPED" };
    }

    if (input.customerId) {
      const customer = await Customer.findOne({ _id: input.customerId, tenantId: input.tenantId }).lean();
      if (customer && !customer.whatsappOptIn) {
        await IntegrationEvent.create({
          tenantId: input.tenantId,
          provider: "WAHA",
          eventId: input.eventKey,
          eventType: "send_text",
          direction: "OUTBOUND",
          status: "SKIPPED_DISCONNECTED",
          responseSummary: "Skipped: customer has not opted in to WhatsApp updates.",
        });
        return { sent: false, provider: "WAHA", reason: "NO_OPT_IN" };
      }
    }

    if (!this.isConfigured()) {
      await IntegrationEvent.create({
        tenantId: input.tenantId,
        provider: "WAHA",
        eventId: input.eventKey,
        eventType: "send_text",
        direction: "OUTBOUND",
        status: "SKIPPED_DISCONNECTED",
        payload: { toPhone: input.toPhone, text: input.text },
        responseSummary: "WAHA_BASE_URL not configured — message queued/skipped cleanly.",
      });
      return { sent: false, provider: "WAHA", reason: "WAHA_DISCONNECTED" };
    }

    const res = await fetch(`${env.WAHA_BASE_URL.replace(/\/$/, "")}/api/sendText`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(env.WAHA_API_KEY ? { "X-Api-Key": env.WAHA_API_KEY } : {}),
      },
      body: JSON.stringify({
        session: env.WAHA_SESSION,
        chatId: normalizePkChatId(input.toPhone),
        text: input.text,
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      await IntegrationEvent.create({
        tenantId: input.tenantId,
        provider: "WAHA",
        eventId: input.eventKey,
        eventType: "send_text",
        direction: "OUTBOUND",
        status: "FAILED",
        errorMessage: errText,
      });
      throw new Error(`WAHA error ${res.status}: ${errText}`);
    }

    const body = (await res.json()) as { id?: string };
    await IntegrationEvent.create({
      tenantId: input.tenantId,
      provider: "WAHA",
      eventId: input.eventKey,
      eventType: "send_text",
      direction: "OUTBOUND",
      status: "PROCESSED",
      payload: { toPhone: input.toPhone },
      responseSummary: `Sent via WAHA (${body.id || "ok"})`,
    });

    return { sent: true, provider: "WAHA", externalId: body.id };
  }
}

class MetaCloudProvider implements WhatsAppProvider {
  name = "meta" as const;

  isConfigured(): boolean {
    return Boolean(env.META_WA_TOKEN && env.META_WA_PHONE_ID);
  }

  async checkStatus() {
    return {
      connected: this.isConfigured(),
      provider: "META_CLOUD_API",
      details: this.isConfigured() ? "Meta Cloud API credentials present" : "Meta Cloud API not configured",
    };
  }

  async sendText(input: WhatsAppMessageInput) {
    if (!this.isConfigured()) {
      return { sent: false, provider: "META_CLOUD_API", reason: "META_DISCONNECTED" };
    }
    const digits = input.toPhone.replace(/\D/g, "");
    const to = digits.startsWith("0") ? `92${digits.slice(1)}` : digits;
    const res = await fetch(`https://graph.facebook.com/v21.0/${env.META_WA_PHONE_ID}/messages`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${env.META_WA_TOKEN}`,
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to,
        type: "text",
        text: { body: input.text },
      }),
    });
    if (!res.ok) throw new Error(`Meta Cloud API HTTP ${res.status}`);
    const data = (await res.json()) as { messages?: Array<{ id?: string }> };
    return { sent: true, provider: "META_CLOUD_API", externalId: data.messages?.[0]?.id };
  }
}

export function getWhatsAppProvider(): WhatsAppProvider {
  return env.WHATSAPP_PROVIDER === "meta" ? new MetaCloudProvider() : new WahaProvider();
}

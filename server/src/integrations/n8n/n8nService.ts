import crypto from "node:crypto";
import { env } from "../../config/env.js";
import { IntegrationEvent } from "../../models/index.js";

export function isN8nConfigured(): boolean {
  return Boolean(env.N8N_BASE_URL);
}

export function signN8nPayload(payload: string): string | null {
  if (!env.N8N_WEBHOOK_SECRET) return null;
  return crypto.createHmac("sha256", env.N8N_WEBHOOK_SECRET).update(payload).digest("hex");
}

export function verifyN8nSignature(rawBody: string, headerSig?: string): boolean {
  if (!env.N8N_WEBHOOK_SECRET) return true;
  if (!headerSig) return false;
  const expected = signN8nPayload(rawBody);
  return headerSig === expected || headerSig === `sha256=${expected}`;
}

async function triggerN8nWebhook(
  tenantId: string,
  webhookPath: string,
  eventType: string,
  eventId: string,
  data: Record<string, unknown>
) {
  if (!isN8nConfigured()) {
    await IntegrationEvent.create({
      tenantId,
      provider: "N8N",
      eventId,
      eventType,
      direction: "OUTBOUND",
      status: "SKIPPED_DISCONNECTED",
      responseSummary: "N8N_BASE_URL not configured — workflow marked disconnected.",
    });
    return { dispatched: false, reason: "N8N_DISCONNECTED" };
  }

  const bodyStr = JSON.stringify({ eventId, eventType, tenantId, timestamp: new Date().toISOString(), data });
  const sig = signN8nPayload(bodyStr);

  const res = await fetch(`${env.N8N_BASE_URL.replace(/\/$/, "")}${webhookPath}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(sig ? { "x-sehatstock-signature": sig } : {}),
    },
    body: bodyStr,
  });

  await IntegrationEvent.create({
    tenantId,
    provider: "N8N",
    eventId,
    eventType,
    direction: "OUTBOUND",
    status: res.ok ? "PROCESSED" : "FAILED",
    responseSummary: `n8n HTTP ${res.status}`,
  });

  return { dispatched: res.ok, status: res.status };
}

export async function dispatchOrderNotification(tenantId: string, order: Record<string, unknown>) {
  return triggerN8nWebhook(
    tenantId,
    env.N8N_ORDER_WEBHOOK_PATH,
    "ORDER_EVENT",
    `n8n-ord-${order._id}-${order.status}-${Date.now()}`,
    order
  );
}

export async function dispatchRestockDraft(tenantId: string, draft: Record<string, unknown>) {
  return triggerN8nWebhook(
    tenantId,
    env.N8N_RESTOCK_WEBHOOK_PATH,
    "RESTOCK_DRAFT_CREATED",
    `n8n-rst-${draft._id}-${Date.now()}`,
    draft
  );
}

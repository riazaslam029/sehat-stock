import { AuditLog } from "../models/index.js";

export async function recordAuditLog(params: {
  tenantId?: string;
  actorType: "USER" | "CUSTOMER" | "SYSTEM" | "AI";
  actorId?: string;
  actorRole?: string;
  action: string;
  resourceType: string;
  resourceId?: string;
  details?: Record<string, unknown>;
  ipAddress?: string;
}) {
  try {
    await AuditLog.create(params);
  } catch (err) {
    console.warn("[AuditLog] Failed to write audit entry:", err);
  }
}

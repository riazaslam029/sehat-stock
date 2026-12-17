import dotenv from "dotenv";
import path from "node:path";

dotenv.config({ path: path.resolve(process.cwd(), ".env") });
dotenv.config({ path: path.resolve(process.cwd(), "../.env") });

export const env = {
  NODE_ENV: process.env.NODE_ENV || "development",
  PORT: Number(process.env.PORT || 5000),
  CLIENT_URL: process.env.CLIENT_URL || "http://localhost:5173",
  MONGODB_URI: process.env.VITEST ? "" : process.env.MONGODB_URI || "",
  USE_IN_MEMORY_MONGO: process.env.VITEST ? true : process.env.USE_IN_MEMORY_MONGO !== "false",
  JWT_SECRET:
    process.env.JWT_SECRET ||
    process.env.AUTH_SECRET ||
    "sehatstock-mern-jwt-dev-secret-change-in-production",
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || "24h",
  GEMINI_API_KEY: process.env.GEMINI_API_KEY || "",
  UPLOAD_DIR: process.env.UPLOAD_DIR || path.resolve(process.cwd(), "private_uploads"),
  // Chatwoot
  CHATWOOT_BASE_URL: process.env.CHATWOOT_BASE_URL || "",
  CHATWOOT_PUBLIC_URL: process.env.CHATWOOT_PUBLIC_URL || process.env.CHATWOOT_BASE_URL || "",
  CHATWOOT_API_ACCESS_TOKEN: process.env.CHATWOOT_API_ACCESS_TOKEN || "",
  CHATWOOT_ACCOUNT_ID: process.env.CHATWOOT_ACCOUNT_ID || "1",
  CHATWOOT_INBOX_ID: process.env.CHATWOOT_INBOX_ID || "1",
  CHATWOOT_WEBSITE_TOKEN: process.env.CHATWOOT_WEBSITE_TOKEN || "",
  CHATWOOT_HMAC_TOKEN: process.env.CHATWOOT_HMAC_TOKEN || "",
  CHATWOOT_WEBHOOK_SECRET: process.env.VITEST ? "" : process.env.CHATWOOT_WEBHOOK_SECRET || "",
  // WAHA
  WAHA_BASE_URL: process.env.WAHA_BASE_URL || "",
  WAHA_API_KEY: process.env.WAHA_API_KEY || "",
  WAHA_SESSION: process.env.WAHA_SESSION || "default",
  WAHA_WEBHOOK_SECRET: process.env.VITEST ? "" : process.env.WAHA_WEBHOOK_SECRET || "",
  WHATSAPP_PROVIDER: (process.env.WHATSAPP_PROVIDER || "waha") as "waha" | "meta",
  // Meta Cloud API fallback adapter
  META_WA_TOKEN: process.env.META_WA_TOKEN || "",
  META_WA_PHONE_ID: process.env.META_WA_PHONE_ID || "",
  // n8n
  N8N_BASE_URL: process.env.N8N_BASE_URL || "",
  N8N_WEBHOOK_SECRET: process.env.VITEST ? "" : process.env.N8N_WEBHOOK_SECRET || "",
  N8N_ORDER_WEBHOOK_PATH: process.env.N8N_ORDER_WEBHOOK_PATH || "/webhook/sehatstock-order-created",
  N8N_RESTOCK_WEBHOOK_PATH: process.env.N8N_RESTOCK_WEBHOOK_PATH || "/webhook/sehatstock-restock-draft",
  N8N_SUPPORT_WEBHOOK_PATH: process.env.N8N_SUPPORT_WEBHOOK_PATH || "/webhook/sehatstock-chatwoot-support",
};

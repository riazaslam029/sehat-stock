import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import compression from "compression";
import morgan from "morgan";
import rateLimit from "express-rate-limit";
import { env } from "./config/env.js";
import { isDatabaseConnected } from "./config/db.js";
import { errorHandler } from "./middleware/errorHandler.js";

import authRoutes from "./routes/auth.js";
import posRoutes from "./routes/pos.js";
import medicinesRoutes from "./routes/medicines.js";
import inventoryRoutes from "./routes/inventory.js";
import suppliersRoutes from "./routes/suppliers.js";
import purchasesRoutes from "./routes/purchases.js";
import returnsRoutes from "./routes/returns.js";
import reportsRoutes from "./routes/reports.js";
import staffRoutes from "./routes/staff.js";
import storefrontRoutes from "./routes/storefront.js";
import customerPortalRoutes from "./routes/customerPortal.js";
import ordersRoutes from "./routes/orders.js";
import platformAdminRoutes from "./routes/platformAdmin.js";
import aiRoutes from "./routes/ai.js";
import integrationsRoutes from "./routes/integrations.js";

export function createApp() {
  const app = express();

  app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
  app.use(
    cors({
      origin: env.CLIENT_URL.split(",").map((s) => s.trim()),
      credentials: true,
    })
  );
  app.use(compression());
  app.use(cookieParser());
  app.use(
    express.json({
      limit: "2mb",
      verify: (req, _res, buf) => {
        (req as express.Request & { rawBody?: string }).rawBody = buf.toString("utf8");
      },
    })
  );
  app.use(express.urlencoded({ extended: true }));

  if (env.NODE_ENV !== "test") {
    app.use(morgan("dev"));
  }

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 120,
    standardHeaders: true,
    legacyHeaders: false,
  });

  app.get("/api/health", (_req, res) => {
    res.json({
      success: true,
      service: "sehatstock-api",
      database: isDatabaseConnected() ? "connected" : "disconnected",
      timestamp: new Date().toISOString(),
    });
  });

  app.use("/api/auth", authLimiter, authRoutes);
  app.use("/api/pos", posRoutes);
  app.use("/api/medicines", medicinesRoutes);
  app.use("/api/inventory", inventoryRoutes);
  app.use("/api/suppliers", suppliersRoutes);
  app.use("/api/purchases", purchasesRoutes);
  app.use("/api/returns", returnsRoutes);
  app.use("/api/reports", reportsRoutes);
  app.use("/api/pharmacy", staffRoutes);
  app.use("/api/storefront", storefrontRoutes);
  app.use("/api/customer", customerPortalRoutes);
  app.use("/api/orders", ordersRoutes);
  app.use("/api/platform-admin", platformAdminRoutes);
  app.use("/api/ai", aiRoutes);
  app.use("/api/integrations", integrationsRoutes);

  app.use((_req, res) => {
    res.status(404).json({ success: false, error: "API route not found", code: "NOT_FOUND" });
  });

  app.use(errorHandler);
  return app;
}

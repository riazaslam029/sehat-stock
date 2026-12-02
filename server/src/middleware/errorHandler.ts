import { Request, Response, NextFunction } from "express";
import { ZodSchema } from "zod";
import { AppError } from "../utils/errors.js";
import { env } from "../config/env.js";

export function validateBody<T>(schema: ZodSchema<T>) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return next(
        new AppError(
          "Validation failed",
          400,
          "VALIDATION_ERROR",
          parsed.error.flatten().fieldErrors
        )
      );
    }
    req.body = parsed.data;
    next();
  };
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      success: false,
      error: err.message,
      code: err.code,
      ...(err.details ? { details: err.details } : {}),
    });
    return;
  }

  // Mongoose duplicate key
  const anyErr = err as { code?: number; keyPattern?: Record<string, unknown>; message?: string };
  if (anyErr?.code === 11000) {
    const fields = Object.keys(anyErr.keyPattern || {}).join(", ");
    res.status(409).json({
      success: false,
      error: `Duplicate record for: ${fields || "unique field"}`,
      code: "DUPLICATE_KEY",
    });
    return;
  }

  console.error("[API Error]", err);
  res.status(500).json({
    success: false,
    error: env.NODE_ENV === "production" ? "Internal server error" : anyErr?.message || "Internal server error",
    code: "INTERNAL_ERROR",
  });
}

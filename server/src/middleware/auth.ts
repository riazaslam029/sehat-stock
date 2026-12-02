import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { AppError } from "../utils/errors.js";
import { PermissionKey, RoleName, User, Customer, Tenant } from "../models/index.js";

export interface AuthContext {
  actorType: "USER" | "CUSTOMER";
  id: string;
  name: string;
  email: string;
  role: RoleName;
  permissions: PermissionKey[];
  tenantId?: string;
  branchId?: string;
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
      tenantId?: string;
    }
  }
}

export const AUTH_COOKIE_NAME = "sehatstock_token";

export function signAuthToken(payload: AuthContext): string {
  return jwt.sign(payload, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions["expiresIn"],
  });
}

export function setAuthCookie(res: Response, token: string): void {
  res.cookie(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    secure: env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 24 * 60 * 60 * 1000,
  });
}

export function clearAuthCookie(res: Response): void {
  res.clearCookie(AUTH_COOKIE_NAME, { path: "/" });
}

function extractToken(req: Request): string | null {
  const cookieToken = req.cookies?.[AUTH_COOKIE_NAME];
  if (cookieToken) return cookieToken;
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    return authHeader.slice(7).trim();
  }
  return null;
}

export async function authenticate(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const token = extractToken(req);
    if (!token) {
      throw new AppError("Authentication required. Please sign in.", 401, "UNAUTHORIZED");
    }

    const decoded = jwt.verify(token, env.JWT_SECRET) as AuthContext;

    if (decoded.actorType === "CUSTOMER") {
      const customer = await Customer.findById(decoded.id).lean();
      if (!customer || customer.status !== "ACTIVE") {
        throw new AppError("Customer account is inactive or not found.", 401, "UNAUTHORIZED");
      }
      const tenant = await Tenant.findById(customer.tenantId).lean();
      if (!tenant || tenant.status === "SUSPENDED") {
        throw new AppError("This pharmacy account is currently suspended.", 403, "TENANT_SUSPENDED");
      }
      req.auth = {
        actorType: "CUSTOMER",
        id: customer._id.toString(),
        name: customer.name,
        email: customer.email,
        role: "CUSTOMER",
        permissions: [],
        tenantId: customer.tenantId.toString(),
        branchId: customer.savedBranchId?.toString(),
      };
      req.tenantId = customer.tenantId.toString();
      return next();
    }

    const user = await User.findById(decoded.id).lean();
    if (!user || user.status !== "ACTIVE") {
      throw new AppError("Staff account is inactive or not found.", 401, "UNAUTHORIZED");
    }

    if (user.role !== "PLATFORM_SUPER_ADMIN") {
      if (!user.tenantId) {
        throw new AppError("User is not bound to any pharmacy tenant.", 403, "NO_TENANT");
      }
      const tenant = await Tenant.findById(user.tenantId).lean();
      if (!tenant || tenant.status === "SUSPENDED") {
        throw new AppError("Pharmacy tenant is suspended. Contact platform support.", 403, "TENANT_SUSPENDED");
      }
      req.tenantId = user.tenantId.toString();
    }

    req.auth = {
      actorType: "USER",
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      role: user.role,
      permissions: (user.permissions || []) as PermissionKey[],
      tenantId: user.tenantId?.toString(),
      branchId: user.branchId?.toString(),
    };
    next();
  } catch (err) {
    if (err instanceof AppError) return next(err);
    next(new AppError("Invalid or expired authentication token.", 401, "INVALID_TOKEN"));
  }
}

export function requireStaff(req: Request, _res: Response, next: NextFunction): void {
  if (!req.auth || req.auth.actorType !== "USER" || req.auth.role === "CUSTOMER") {
    return next(new AppError("Pharmacy staff authorization required.", 403, "FORBIDDEN"));
  }
  if (req.auth.role === "PLATFORM_SUPER_ADMIN") {
    return next(new AppError("Use Super Admin endpoints for platform operations.", 403, "FORBIDDEN"));
  }
  if (!req.tenantId) {
    return next(new AppError("Tenant context could not be resolved.", 403, "NO_TENANT"));
  }
  next();
}

export function requireCustomer(req: Request, _res: Response, next: NextFunction): void {
  if (!req.auth || req.auth.actorType !== "CUSTOMER") {
    return next(new AppError("Customer authentication required.", 403, "FORBIDDEN"));
  }
  next();
}

export function requireSuperAdmin(req: Request, _res: Response, next: NextFunction): void {
  if (!req.auth || req.auth.role !== "PLATFORM_SUPER_ADMIN") {
    return next(new AppError("Platform Super Admin access required.", 403, "FORBIDDEN"));
  }
  next();
}

export function requireRoles(...roles: RoleName[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.auth || !roles.includes(req.auth.role)) {
      return next(
        new AppError(`Required role: ${roles.join(" or ")}`, 403, "INSUFFICIENT_ROLE")
      );
    }
    next();
  };
}

export function requirePermission(...perms: PermissionKey[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.auth) {
      return next(new AppError("Authentication required.", 401, "UNAUTHORIZED"));
    }
    if (req.auth.role === "PHARMACY_OWNER") return next();
    const hasAll = perms.every((p) => req.auth!.permissions.includes(p));
    if (!hasAll) {
      return next(
        new AppError(`Missing required permission: ${perms.join(", ")}`, 403, "FORBIDDEN")
      );
    }
    next();
  };
}

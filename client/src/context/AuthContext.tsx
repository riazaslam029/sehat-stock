import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import { apiRequest } from "../services/api";

export type RoleName =
  | "PLATFORM_SUPER_ADMIN"
  | "PHARMACY_OWNER"
  | "PHARMACY_ADMIN"
  | "PHARMACY_MANAGER"
  | "PHARMACIST"
  | "CASHIER"
  | "INVENTORY_STAFF"
  | "CUSTOMER";

export interface AuthUser {
  actorType: "USER" | "CUSTOMER";
  id: string;
  name: string;
  email: string;
  role: RoleName;
  permissions: string[];
  tenantId?: string;
  branchId?: string;
}

export interface TenantInfo {
  _id: string;
  name: string;
  slug: string;
  status: string;
  settings?: {
    staffMaxDiscountPercent: number;
    fefoEnabled: boolean;
    currency: string;
    timezone: string;
    receiptDisclaimer: string;
  };
}

export interface PharmacyInfo {
  _id: string;
  name: string;
  slug: string;
  phone: string;
  address: string;
  city: string;
  drugLicenseNo?: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  tenant: TenantInfo | null;
  pharmacy: PharmacyInfo | null;
  loading: boolean;
  refreshMe: () => Promise<void>;
  setSessionData: (token: string, user: AuthUser, tenant?: TenantInfo | null, pharmacy?: PharmacyInfo | null) => void;
  logout: () => Promise<void>;
  hasPermission: (perm: string) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [tenant, setTenant] = useState<TenantInfo | null>(null);
  const [pharmacy, setPharmacy] = useState<PharmacyInfo | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshMe = useCallback(async () => {
    try {
      const res = await apiRequest<{ user: AuthUser; tenant: TenantInfo | null; pharmacy: PharmacyInfo | null }>(
        "/auth/me"
      );
      setUser(res.user);
      setTenant(res.tenant);
      setPharmacy(res.pharmacy);
    } catch {
      setUser(null);
      setTenant(null);
      setPharmacy(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshMe();
  }, [refreshMe]);

  const setSessionData = (
    token: string,
    nextUser: AuthUser,
    nextTenant?: TenantInfo | null,
    nextPharmacy?: PharmacyInfo | null
  ) => {
    if (token) localStorage.setItem("sehatstock_token", token);
    setUser(nextUser);
    if (nextTenant !== undefined) setTenant(nextTenant);
    if (nextPharmacy !== undefined) setPharmacy(nextPharmacy);
  };

  const logout = async () => {
    try {
      await apiRequest("/auth/logout", { method: "POST" });
    } catch {}
    localStorage.removeItem("sehatstock_token");
    setUser(null);
    setTenant(null);
    setPharmacy(null);
  };

  const hasPermission = (perm: string) => {
    if (!user) return false;
    if (user.role === "PHARMACY_OWNER") return true;
    return user.permissions.includes(perm);
  };

  return (
    <AuthContext.Provider
      value={{ user, tenant, pharmacy, loading, refreshMe, setSessionData, logout, hasPermission }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}

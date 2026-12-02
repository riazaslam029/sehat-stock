import React, { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { PublicLayout } from "../../components/PublicLayout";
import { apiRequest } from "../../services/api";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../components/ToastProvider";

export const StaffLoginPage: React.FC = () => {
  const navigate = useNavigate();
  const { setSessionData } = useAuth();
  const { showToast } = useToast();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const getTargetRoute = (u: { role: string; permissions?: string[] }) => {
    if (u.role === "PLATFORM_SUPER_ADMIN") return "/super-admin";
    if (u.role === "PHARMACIST") return "/app/orders";
    if (u.role === "PHARMACY_OWNER" || u.permissions?.includes("POS")) return "/app/pos";
    return "/app/inventory";
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setLoading(true);
    try {
      const res = await apiRequest("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      setSessionData(res.token, res.user, res.tenant);
      showToast(`Welcome back, ${res.user.name}`, "success");
      navigate(getTargetRoute(res.user));
    } catch (err: any) {
      const msg = err.message || "Invalid email or password";
      setErrorMsg(msg);
      showToast(msg, "error");
    } finally {
      setLoading(false);
    }
  };

  const handleDemo = async (role: string) => {
    setLoading(true);
    try {
      const res = await apiRequest("/auth/demo-login", {
        method: "POST",
        body: JSON.stringify({ role }),
      });
      setSessionData(res.token, res.user, res.tenant);
      showToast(`Signed in as ${res.user.name} (${role})`, "success");
      navigate(getTargetRoute(res.user));
    } catch (err: any) {
      showToast(err.message || "Demo login failed", "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <PublicLayout>
      <div className="max-w-lg mx-auto px-4 py-12 space-y-6">
        <div className="panel-card space-y-5">
          <div>
            <span className="badge badge-tomato">Pharmacy &amp; Platform Auth</span>
            <h1 className="text-2xl font-extrabold uppercase mt-2">Staff &amp; Admin Sign In</h1>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3">
            {errorMsg && (
              <div
                role="alert"
                className="p-2.5 rounded-lg text-xs font-semibold border"
                style={{ backgroundColor: "var(--danger-soft)", color: "var(--danger)", borderColor: "var(--danger)" }}
              >
                {errorMsg}
              </div>
            )}
            <div className="form-field">
              <label>Email</label>
              <input
                type="email"
                className="mini-input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                placeholder="owner@sehatstock.pk"
              />
            </div>
            <div className="form-field">
              <label>Password</label>
              <input
                type="password"
                className="mini-input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                placeholder="••••••••"
              />
            </div>
            <button type="submit" disabled={loading} className="saas-btn saas-btn-tomato w-full h-10">
              {loading ? "Signing In..." : "Sign In"}
            </button>
          </form>

          <div className="border-t border-[var(--ink)]/10 pt-4 space-y-2">
            <p className="text-xs font-bold uppercase text-[var(--ink)]/60">1-Click Evaluation Presets</p>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => handleDemo("PHARMACY_OWNER")} className="saas-btn saas-btn-ink">
                Pharmacy Owner
              </button>
              <button type="button" onClick={() => handleDemo("CASHIER")} className="saas-btn saas-btn-outline">
                Counter Cashier
              </button>
              <button type="button" onClick={() => handleDemo("PHARMACIST")} className="saas-btn saas-btn-outline">
                Pharmacist
              </button>
              <button type="button" onClick={() => handleDemo("PHARMACY_MANAGER")} className="saas-btn saas-btn-outline">
                Branch Manager
              </button>
              <button type="button" onClick={() => handleDemo("INVENTORY_STAFF")} className="saas-btn saas-btn-outline">
                Inventory Staff
              </button>
              <button type="button" onClick={() => handleDemo("PLATFORM_SUPER_ADMIN")} className="saas-btn saas-btn-sage">
                SaaS Super Admin
              </button>
            </div>
          </div>

          <div className="flex justify-between text-xs pt-2">
            <Link to="/forgot-password" className="underline">Forgot password?</Link>
            <Link to="/register-pharmacy" className="font-bold text-[var(--margin)] underline">Register New Pharmacy →</Link>
          </div>
        </div>
      </div>
    </PublicLayout>
  );
};

export const RegisterPharmacyPage: React.FC = () => {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { setSessionData } = useAuth();
  const { showToast } = useToast();
  const [form, setForm] = useState({
    pharmacyName: "",
    slug: "",
    city: "Lahore",
    address: "",
    phone: "+92 300 ",
    ownerName: "",
    ownerEmail: "",
    password: "",
    planCode: params.get("plan") || "FREE_TRIAL",
  });
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await apiRequest("/auth/register-pharmacy", {
        method: "POST",
        body: JSON.stringify(form),
      });
      setSessionData(res.token, res.user, res.tenant, res.pharmacy);
      showToast(`Pharmacy "${res.pharmacy.name}" created!`, "success");
      navigate("/app/dashboard");
    } catch (err: any) {
      showToast(err.message || "Registration failed", "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <PublicLayout>
      <div className="max-w-xl mx-auto px-4 py-12">
        <div className="panel-card space-y-5">
          <div>
            <span className="badge badge-butter">Multi-Tenant SaaS Onboarding</span>
            <h1 className="text-2xl font-extrabold uppercase mt-2">Register Your Pharmacy</h1>
          </div>
          <form onSubmit={handleSubmit} className="grid sm:grid-cols-2 gap-3">
            <div className="form-field sm:col-span-2">
              <label>Pharmacy Business Name</label>
              <input
                className="mini-input"
                required
                value={form.pharmacyName}
                onChange={(e) => {
                  const val = e.target.value;
                  setForm({
                    ...form,
                    pharmacyName: val,
                    slug: val.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""),
                  });
                }}
                placeholder="MedCare Plus Pharmacy"
              />
            </div>
            <div className="form-field sm:col-span-2">
              <label>Storefront URL Slug (/store/slug)</label>
              <input
                className="mini-input"
                required
                value={form.slug}
                onChange={(e) => setForm({ ...form, slug: e.target.value })}
                placeholder="medcare-plus-pharmacy"
              />
            </div>
            <div className="form-field">
              <label>City</label>
              <input className="mini-input" required value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
            </div>
            <div className="form-field">
              <label>Phone (PK)</label>
              <input className="mini-input" required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </div>
            <div className="form-field sm:col-span-2">
              <label>Branch Street Address</label>
              <input className="mini-input" required value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} placeholder="Shop 5, Main Market, Gulberg II" />
            </div>
            <div className="form-field">
              <label>Owner Full Name</label>
              <input className="mini-input" required value={form.ownerName} onChange={(e) => setForm({ ...form, ownerName: e.target.value })} />
            </div>
            <div className="form-field">
              <label>Owner Email</label>
              <input type="email" className="mini-input" required value={form.ownerEmail} onChange={(e) => setForm({ ...form, ownerEmail: e.target.value })} />
            </div>
            <div className="form-field">
              <label>Password (min 6 chars)</label>
              <input type="password" className="mini-input" required minLength={6} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
            </div>
            <div className="form-field">
              <label>SaaS Plan</label>
              <select className="mini-input" value={form.planCode} onChange={(e) => setForm({ ...form, planCode: e.target.value })}>
                <option value="FREE_TRIAL">Free Trial (14 Days)</option>
                <option value="STARTER">Starter (PKR 4,500/mo)</option>
                <option value="PROFESSIONAL">Professional (PKR 11,500/mo)</option>
                <option value="ENTERPRISE">Enterprise (PKR 24,000/mo)</option>
              </select>
            </div>
            <button type="submit" disabled={loading} className="saas-btn saas-btn-tomato sm:col-span-2 h-10 mt-2">
              {loading ? "Provisioning Tenant..." : "Create Pharmacy Workspace"}
            </button>
          </form>
        </div>
      </div>
    </PublicLayout>
  );
};

export const CustomerLoginPage: React.FC = () => {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { setSessionData } = useAuth();
  const { showToast } = useToast();
  const [email, setEmail] = useState("customer@sehatstock.pk");
  const [password, setPassword] = useState("demo1234");
  const [pharmacySlug, setPharmacySlug] = useState("central-health-pharmacy");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await apiRequest("/auth/customer/login", {
        method: "POST",
        body: JSON.stringify({ email, password, pharmacySlug }),
      });
      setSessionData(res.token, res.user);
      showToast(`Signed in as ${res.user.name}`, "success");
      const redirectTo = params.get("redirect");
      navigate(redirectTo && redirectTo.startsWith("/") ? redirectTo : "/portal");
    } catch (err: any) {
      showToast(err.message || "Customer login failed", "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <PublicLayout>
      <div className="max-w-md mx-auto px-4 py-12">
        <div className="panel-card space-y-4">
          <span className="badge badge-sky">Customer Portal</span>
          <h1 className="text-2xl font-extrabold uppercase">Customer Sign In</h1>
          <p className="text-xs text-[var(--ink)]/70">
            Demo credentials pre-filled for Central Health Pharmacy (<code>customer@sehatstock.pk</code> / <code>demo1234</code>).
          </p>
          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="form-field">
              <label>Pharmacy Slug</label>
              <input className="mini-input" value={pharmacySlug} onChange={(e) => setPharmacySlug(e.target.value)} required />
            </div>
            <div className="form-field">
              <label>Email</label>
              <input type="email" className="mini-input" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </div>
            <div className="form-field">
              <label>Password</label>
              <input type="password" className="mini-input" value={password} onChange={(e) => setPassword(e.target.value)} required />
            </div>
            <button type="submit" disabled={loading} className="saas-btn saas-btn-tomato w-full h-10">
              {loading ? "Signing In..." : "Sign In to Customer Portal"}
            </button>
          </form>
          <div className="flex justify-between text-xs pt-2">
            <Link to="/forgot-password" className="underline">Forgot password?</Link>
            <Link to="/customer/signup" className="font-bold text-[var(--margin)] underline">Create Customer Account →</Link>
          </div>
        </div>
      </div>
    </PublicLayout>
  );
};

export const CustomerSignupPage: React.FC = () => {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { setSessionData } = useAuth();
  const { showToast } = useToast();
  const [form, setForm] = useState({
    pharmacySlug: params.get("store") || "central-health-pharmacy",
    name: "",
    email: "",
    phone: "+92 3",
    password: "",
    whatsappOptIn: true,
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest("/auth/customer/signup", {
        method: "POST",
        body: JSON.stringify(form),
      });
      setSessionData(res.token, res.user);
      showToast("Customer account created!", "success");
      navigate(`/store/${res.pharmacySlug}`);
    } catch (err: any) {
      showToast(err.message || "Signup failed", "error");
    }
  };

  return (
    <PublicLayout>
      <div className="max-w-md mx-auto px-4 py-12">
        <div className="panel-card space-y-4">
          <span className="badge badge-sage">Customer Sign Up</span>
          <h1 className="text-2xl font-extrabold uppercase">Create Patient Account</h1>
          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="form-field">
              <label>Pharmacy Storefront Slug</label>
              <input className="mini-input" value={form.pharmacySlug} onChange={(e) => setForm({ ...form, pharmacySlug: e.target.value })} required />
            </div>
            <div className="form-field">
              <label>Full Name</label>
              <input className="mini-input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
            </div>
            <div className="form-field">
              <label>Email</label>
              <input type="email" className="mini-input" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
            </div>
            <div className="form-field">
              <label>Pakistani Mobile (WhatsApp)</label>
              <input className="mini-input" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} required placeholder="+92 300 1234567" />
            </div>
            <div className="form-field">
              <label>Password</label>
              <input type="password" className="mini-input" minLength={6} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required />
            </div>
            <label className="flex items-center gap-2 text-xs font-semibold">
              <input type="checkbox" checked={form.whatsappOptIn} onChange={(e) => setForm({ ...form, whatsappOptIn: e.target.checked })} />
              Receive order status updates on WhatsApp
            </label>
            <button type="submit" className="saas-btn saas-btn-tomato w-full h-10">Register Account</button>
          </form>
        </div>
      </div>
    </PublicLayout>
  );
};

export const ForgotPasswordPage: React.FC = () => {
  const { showToast } = useToast();
  const [email, setEmail] = useState("");
  const [actorType, setActorType] = useState<"CUSTOMER" | "USER">("CUSTOMER");
  const [devToken, setDevToken] = useState<string | null>(null);
  const [token, setToken] = useState("");
  const [newPassword, setNewPassword] = useState("");

  const requestToken = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<{ devResetToken?: string; message: string }>("/auth/forgot-password", {
        method: "POST",
        body: JSON.stringify({ email, actorType }),
      });
      if (res.devResetToken) setDevToken(res.devResetToken);
      showToast(res.message, "success");
    } catch (err: any) {
      showToast(err.message, "error");
    }
  };

  const resetNow = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest("/auth/reset-password", {
        method: "POST",
        body: JSON.stringify({ email, token, newPassword, actorType }),
      });
      showToast("Password reset successfully! Please sign in.", "success");
    } catch (err: any) {
      showToast(err.message, "error");
    }
  };

  return (
    <PublicLayout>
      <div className="max-w-md mx-auto px-4 py-12 space-y-6">
        <div className="panel-card space-y-4">
          <h1 className="text-xl font-extrabold uppercase">Reset Password</h1>
          <form onSubmit={requestToken} className="space-y-3">
            <select className="mini-input" value={actorType} onChange={(e) => setActorType(e.target.value as any)}>
              <option value="CUSTOMER">Customer Account</option>
              <option value="USER">Pharmacy Staff Account</option>
            </select>
            <input type="email" className="mini-input" placeholder="Account email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            <button type="submit" className="saas-btn saas-btn-ink w-full">Request Reset Token</button>
          </form>
          {devToken && (
            <div className="p-2 rounded bg-[var(--hl)] text-xs font-mono break-all">
              Dev Reset Token: {devToken}
            </div>
          )}
          <form onSubmit={resetNow} className="space-y-3 pt-3 border-t border-[var(--ink)]/10">
            <input className="mini-input" placeholder="Reset token" value={token} onChange={(e) => setToken(e.target.value)} required />
            <input type="password" className="mini-input" placeholder="New password" minLength={6} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required />
            <button type="submit" className="saas-btn saas-btn-tomato w-full">Update Password</button>
          </form>
        </div>
      </div>
    </PublicLayout>
  );
};

import React from "react";
import { Link, useLocation } from "react-router-dom";
import { Sun, Moon, Contrast, Activity } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";

export const BrandLogo: React.FC<{ inverted?: boolean }> = ({ inverted = false }) => (
  <Link to="/" className="inline-flex items-center gap-2.5 group select-none">
    <span
      className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-transform group-hover:scale-105"
      style={{
        background: inverted
          ? "linear-gradient(135deg, #4f46e5 0%, #10b981 100%)"
          : "linear-gradient(135deg, #0f102b 0%, #4f46e5 100%)",
        color: "#ffffff",
        boxShadow: "0 4px 12px -4px rgba(79, 70, 229, 0.45)",
      }}
    >
      <Activity className="w-5 h-5" />
    </span>
    <span className="flex flex-col leading-none">
      <span
        className="font-archivo font-extrabold text-lg tracking-tight"
        style={{ color: inverted ? "#ffffff" : "var(--ink)" }}
      >
        Sehat Stock
      </span>
      <span
        className="text-[10px] font-semibold tracking-wide uppercase"
        style={{ color: inverted ? "#a5b4fc" : "var(--muted)" }}
      >
        Clinical Pharmacy SaaS
      </span>
    </span>
  </Link>
);

export const ThemeToggleButton: React.FC = () => {
  const { theme, cycleTheme } = useTheme();
  const label = theme === "light" ? "Light" : theme === "dark" ? "Dark" : "Contrast";
  const Icon = theme === "light" ? Sun : theme === "dark" ? Moon : Contrast;

  return (
    <button
      type="button"
      onClick={cycleTheme}
      title="Switch theme: Light Porcelain / Midnight Obsidian / High Contrast"
      className="saas-btn saas-btn-outline"
      style={{ height: 36, padding: "0 11px" }}
    >
      <Icon className="w-3.5 h-3.5" style={{ color: "var(--accent)" }} />
      <span className="hidden sm:inline">{label}</span>
    </button>
  );
};

export const PublicLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const location = useLocation();

  const navItems = [
    { to: "/features", label: "Features" },
    { to: "/solutions", label: "Solutions" },
    { to: "/pricing", label: "Pricing" },
    { to: "/stores", label: "Storefronts" },
    { to: "/about", label: "About" },
    { to: "/contact", label: "Contact" },
  ];

  const dashboardPath =
    user?.role === "PLATFORM_SUPER_ADMIN"
      ? "/super-admin"
      : user?.actorType === "CUSTOMER"
      ? "/portal"
      : user
      ? user.role === "PHARMACY_OWNER" || user.permissions.includes("POS")
        ? "/app/pos"
        : "/app/inventory"
      : "/login";

  return (
    <div className="min-h-screen flex flex-col grid-paper" style={{ color: "var(--ink)" }}>
      <header
        className="sticky top-0 z-40 backdrop-blur-md"
        style={{
          backgroundColor: "color-mix(in srgb, var(--surface) 90%, transparent)",
          borderBottom: "1px solid var(--line)",
        }}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <BrandLogo />

          <nav className="hidden lg:flex items-center gap-1">
            {navItems.map((item) => {
              const active = location.pathname === item.to;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className="px-3.5 py-2 rounded-lg text-sm font-semibold transition-colors"
                  style={{
                    color: active ? "var(--accent)" : "var(--muted)",
                    backgroundColor: active ? "var(--accent-soft)" : "transparent",
                  }}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2.5">
            <ThemeToggleButton />
            <Link
              to="/customer/login"
              className="hidden sm:inline-flex saas-btn saas-btn-outline"
              style={{ height: 36 }}
            >
              Customer Portal
            </Link>
            <Link to={dashboardPath} className="saas-btn saas-btn-tomato" style={{ height: 36 }}>
              {user ? "Open Workspace" : "Sign In"}
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">{children}</main>

      <footer
        className="py-12"
        style={{
          backgroundColor: "#0f102b",
          color: "#f1f5ff",
          borderTop: "1px solid rgba(255,255,255,0.08)",
        }}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 md:grid-cols-4 gap-8 text-sm">
          <div className="space-y-3">
            <BrandLogo inverted />
            <p className="text-xs leading-relaxed" style={{ color: "#a5b4fc" }}>
              Multi-tenant MERN Pharmacy POS, atomic FEFO batch protection, customer storefront &amp; Rx portal, Chatwoot + WAHA WhatsApp support, and n8n AI automation.
            </p>
          </div>

          <div>
            <h4 className="font-bold uppercase text-xs tracking-wider mb-3" style={{ color: "#10b981" }}>
              Platform
            </h4>
            <ul className="space-y-2 text-xs" style={{ color: "#c7d0eb" }}>
              <li><Link to="/features" className="hover:text-white transition">POS &amp; FEFO Features</Link></li>
              <li><Link to="/solutions" className="hover:text-white transition">Pharmacy Solutions</Link></li>
              <li><Link to="/pricing" className="hover:text-white transition">SaaS Plans (PKR)</Link></li>
              <li><Link to="/register-pharmacy" className="hover:text-white transition">Register Pharmacy</Link></li>
            </ul>
          </div>

          <div>
            <h4 className="font-bold uppercase text-xs tracking-wider mb-3" style={{ color: "#a5b4fc" }}>
              Portals
            </h4>
            <ul className="space-y-2 text-xs" style={{ color: "#c7d0eb" }}>
              <li><Link to="/stores" className="hover:text-white transition">Browse Pharmacies</Link></li>
              <li><Link to="/store/central-health-pharmacy" className="hover:text-white transition">Central Health Storefront</Link></li>
              <li><Link to="/customer/login" className="hover:text-white transition">Customer Sign In</Link></li>
              <li><Link to="/login" className="hover:text-white transition">Pharmacy Staff / Super Admin</Link></li>
            </ul>
          </div>

          <div>
            <h4 className="font-bold uppercase text-xs tracking-wider mb-3" style={{ color: "#38bdf8" }}>
              Compliance &amp; Ops
            </h4>
            <ul className="space-y-2 text-xs" style={{ color: "#c7d0eb" }}>
              <li><Link to="/about" className="hover:text-white transition">About Sehat Stock</Link></li>
              <li><Link to="/contact" className="hover:text-white transition">Contact &amp; Demo</Link></li>
              <li style={{ color: "#8b95bf" }}>Asia/Karachi (PKT) · PKR Ledger</li>
            </ul>
          </div>
        </div>
      </footer>
    </div>
  );
};

import React from "react";
import { Link, useLocation } from "react-router-dom";
import { Sun, Moon, Contrast } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";

export const ThemeToggleButton: React.FC = () => {
  const { theme, cycleTheme } = useTheme();
  const label = theme === "light" ? "Paper" : theme === "dark" ? "Night" : "Contrast";
  const Icon = theme === "light" ? Sun : theme === "dark" ? Moon : Contrast;

  return (
    <button
      type="button"
      onClick={cycleTheme}
      title="Switch theme: Graph Paper / Night Notebook / High Contrast"
      className="saas-btn saas-btn-outline"
      style={{ height: 34, padding: "0 10px" }}
    >
      <Icon className="w-3.5 h-3.5" />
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
        className="sticky top-0 z-40 backdrop-blur"
        style={{
          backgroundColor: "color-mix(in srgb, var(--surface) 92%, transparent)",
          borderBottom: "2px solid var(--ink)",
        }}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <Link
            to="/"
            className="font-yellowtail text-2xl sm:text-3xl px-2.5 py-0.5 rounded-lg -rotate-2 select-none"
            style={{
              backgroundColor: "var(--hl)",
              color: "var(--hl-ink)",
              border: "2px solid var(--ink)",
              boxShadow: "2px 2px 0 var(--ink)",
            }}
          >
            Sehat Stock
          </Link>

          <nav
            className="hidden lg:flex items-center gap-5 px-4 py-2 rounded-lg"
            style={{
              backgroundColor: "var(--surface)",
              border: "1.5px solid var(--ink)",
              boxShadow: "2px 2px 0 var(--ink)",
            }}
          >
            {navItems.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className="mono text-xs font-bold uppercase tracking-wide transition-colors"
                style={{
                  color: location.pathname === item.to ? "var(--margin)" : "var(--ink)",
                  textDecoration: location.pathname === item.to ? "underline" : "none",
                  textUnderlineOffset: "4px",
                }}
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <ThemeToggleButton />
            <Link to="/customer/login" className="hidden sm:inline-flex saas-btn saas-btn-outline" style={{ height: 34 }}>
              Customer Portal
            </Link>
            <Link to={dashboardPath} className="saas-btn saas-btn-tomato" style={{ height: 34 }}>
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: "var(--margin)" }} />
              {user ? "Open App" : "Sign In"}
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">{children}</main>

      <footer
        className="py-10"
        style={{
          backgroundColor: "#0f1a2b",
          color: "#e8eef7",
          borderTop: "2px solid var(--ink)",
        }}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 md:grid-cols-4 gap-8 text-sm">
          <div>
            <div
              className="inline-block font-yellowtail text-2xl px-2.5 py-0.5 rounded-lg mb-3"
              style={{ backgroundColor: "#f7e64a", color: "#172a46", border: "2px solid #ffffff" }}
            >
              Sehat Stock
            </div>
            <p className="text-xs leading-relaxed" style={{ color: "#b7c4d8" }}>
              Clinical Graph-Ledger Pharmacy POS, FEFO Inventory, Customer Storefront, Chatwoot Support, WAHA WhatsApp &amp; n8n AI Automation SaaS.
            </p>
          </div>
          <div>
            <h4 className="mono font-bold uppercase text-xs tracking-wider mb-3" style={{ color: "#f7e64a" }}>
              Platform
            </h4>
            <ul className="space-y-1.5 text-xs" style={{ color: "#b7c4d8" }}>
              <li><Link to="/features" className="hover:text-white">POS &amp; FEFO Features</Link></li>
              <li><Link to="/solutions" className="hover:text-white">Pharmacy Solutions</Link></li>
              <li><Link to="/pricing" className="hover:text-white">SaaS Plans (PKR)</Link></li>
              <li><Link to="/register-pharmacy" className="hover:text-white">Register Pharmacy</Link></li>
            </ul>
          </div>
          <div>
            <h4 className="mono font-bold uppercase text-xs tracking-wider mb-3" style={{ color: "#7fb2ff" }}>
              Portals
            </h4>
            <ul className="space-y-1.5 text-xs" style={{ color: "#b7c4d8" }}>
              <li><Link to="/stores" className="hover:text-white">Browse Pharmacies</Link></li>
              <li><Link to="/store/central-health-pharmacy" className="hover:text-white">Central Health Storefront</Link></li>
              <li><Link to="/customer/login" className="hover:text-white">Customer Sign In</Link></li>
              <li><Link to="/login" className="hover:text-white">Pharmacy Staff / Super Admin</Link></li>
            </ul>
          </div>
          <div>
            <h4 className="mono font-bold uppercase text-xs tracking-wider mb-3" style={{ color: "#6fd394" }}>
              Support &amp; Compliance
            </h4>
            <ul className="space-y-1.5 text-xs" style={{ color: "#b7c4d8" }}>
              <li><Link to="/about" className="hover:text-white">About Sehat Stock</Link></li>
              <li><Link to="/contact" className="hover:text-white">Contact &amp; Demo</Link></li>
              <li style={{ color: "#8295b1" }}>Asia/Karachi (PKT) · PKR</li>
            </ul>
          </div>
        </div>
      </footer>
    </div>
  );
};

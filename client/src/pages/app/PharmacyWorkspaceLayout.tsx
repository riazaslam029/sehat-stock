import React, { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { apiRequest } from "../../services/api";
import { ThemeToggleButton } from "../../components/PublicLayout";

const NAV_ITEMS = [
  { to: "/app/dashboard", label: "Dashboard", perm: "REPORTS" },
  { to: "/app/pos", label: "POS Terminal", perm: "POS" },
  { to: "/app/medicines", label: "Medicines", perm: "INVENTORY" },
  { to: "/app/inventory", label: "Batches & Expiry", perm: "INVENTORY" },
  { to: "/app/orders", label: "Online Orders", perm: "ORDERS" },
  { to: "/app/prescriptions", label: "Prescriptions (Rx)", perm: "PRESCRIPTION_REVIEW" },
  { to: "/app/sales", label: "Sales & Invoices", perm: "SALES" },
  { to: "/app/returns", label: "Customer Returns", perm: "RETURNS" },
  { to: "/app/purchases", label: "Purchases & POs", perm: "PURCHASES" },
  { to: "/app/suppliers", label: "Suppliers", perm: "SUPPLIERS" },
  { to: "/app/customers", label: "Customers", perm: "CUSTOMERS" },
  { to: "/app/reports", label: "Reports", perm: "REPORTS" },
  { to: "/app/ai-search", label: "AI Semantic Search", perm: "AI_TOOLS" },
  { to: "/app/ai-assistant", label: "AI Assistant", perm: "AI_TOOLS" },
  { to: "/app/automation", label: "AI Restock", perm: "AI_TOOLS" },
  { to: "/app/integrations", label: "Chatwoot · WAHA · n8n", perm: "ORDERS" },
  { to: "/app/staff", label: "Staff & Branches", perm: "STAFF" },
  { to: "/app/settings", label: "Settings", perm: "SETTINGS" },
];

export const PharmacyWorkspaceLayout: React.FC = () => {
  const { user, tenant, pharmacy, logout, hasPermission } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [branches, setBranches] = useState<any[]>([]);
  const [selectedBranchId, setSelectedBranchId] = useState<string>(user?.branchId || "");

  useEffect(() => {
    apiRequest<{ data: any[] }>("/pharmacy/branches")
      .then((res) => {
        setBranches(res.data || []);
        if (!selectedBranchId && res.data?.length) setSelectedBranchId(res.data[0]._id);
      })
      .catch(() => {});
  }, []);

  const isPosMode = location.pathname.startsWith("/app/pos");
  const visibleNav = NAV_ITEMS.filter((item) => hasPermission(item.perm));

  return (
    <div id="app-workspace" className="open">
      <header className="saas-topbar">
        <div className="saas-brand-group">
          <span className="saas-logo">Sehat Stock</span>
          <div className="saas-mode-switch">
            {hasPermission("POS") && (
              <button
                type="button"
                className={`saas-mode-btn ${isPosMode ? "active" : ""}`}
                onClick={() => navigate("/app/pos")}
              >
                Cashier POS
              </button>
            )}
            <button
              type="button"
              className={`saas-mode-btn ${!isPosMode ? "active" : ""}`}
              onClick={() => navigate(visibleNav[0]?.to || "/app/pos")}
            >
              Admin SaaS
            </button>
          </div>
          <span className="hidden xl:inline badge badge-butter">
            {pharmacy?.name || tenant?.name} · {user?.role}
          </span>
        </div>

        <div className="saas-controls">
          <ThemeToggleButton />
          <select
            className="saas-select"
            value={selectedBranchId}
            onChange={(e) => setSelectedBranchId(e.target.value)}
            aria-label="Select Branch"
          >
            {branches.map((b) => (
              <option key={b._id} value={b._id}>
                {b.name}
              </option>
            ))}
          </select>

          <span className="saas-shift-pill">
            <span className="saas-shift-dot" />
            {user?.name}
          </span>

          {pharmacy?.slug && (
            <button
              type="button"
              className="saas-btn saas-btn-outline"
              onClick={() => navigate(`/store/${pharmacy.slug}`)}
            >
              Storefront
            </button>
          )}

          <button
            type="button"
            className="saas-btn saas-btn-ink"
            onClick={async () => {
              await logout();
              navigate("/");
            }}
          >
            Sign Out
          </button>
        </div>
      </header>

      <div className="saas-body">
        {isPosMode ? (
          <Outlet context={{ selectedBranchId }} />
        ) : (
          <div className="admin-layout">
            <aside className="admin-sidebar">
              <div className="admin-nav-list">
                {visibleNav.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    className={({ isActive }) => `admin-nav-btn ${isActive ? "active" : ""}`}
                  >
                    {item.label}
                  </NavLink>
                ))}
              </div>
              <div className="saas-plan-box">
                <div style={{ fontWeight: 800, color: "var(--butter)", textTransform: "uppercase" }}>
                  {tenant?.status || "ACTIVE"} TENANT
                </div>
                <div style={{ opacity: 0.75, marginTop: 4 }}>
                  {branches.length} Branch(es) · Asia/Karachi
                </div>
              </div>
            </aside>
            <section className="admin-content">
              <Outlet context={{ selectedBranchId }} />
            </section>
          </div>
        )}
      </div>
    </div>
  );
};

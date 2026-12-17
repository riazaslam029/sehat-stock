import React, { useEffect, useMemo, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  Activity,
  LayoutDashboard,
  ShoppingCart,
  Pill,
  Package,
  ShoppingBag,
  FileCheck2,
  Receipt,
  RotateCcw,
  Truck,
  Store,
  Users,
  BarChart3,
  Search,
  Sparkles,
  Bot,
  MessageSquare,
  Shield,
  Settings,
  Bell,
  ChevronLeft,
  ChevronRight,
  LogOut,
  ExternalLink,
  X,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { apiRequest } from "../../services/api";
import { ThemeToggleButton } from "../../components/PublicLayout";

const NAV_ITEMS = [
  { to: "/app/dashboard", label: "Dashboard", perm: "REPORTS", icon: LayoutDashboard },
  { to: "/app/pos", label: "POS Terminal", perm: "POS", icon: ShoppingCart },
  { to: "/app/medicines", label: "Medicines", perm: "INVENTORY", icon: Pill },
  { to: "/app/inventory", label: "Batches & Expiry", perm: "INVENTORY", icon: Package },
  { to: "/app/orders", label: "Online Orders", perm: "ORDERS", icon: ShoppingBag },
  { to: "/app/prescriptions", label: "Prescriptions (Rx)", perm: "PRESCRIPTION_REVIEW", icon: FileCheck2 },
  { to: "/app/sales", label: "Sales & Invoices", perm: "SALES", icon: Receipt },
  { to: "/app/returns", label: "Customer Returns", perm: "RETURNS", icon: RotateCcw },
  { to: "/app/purchases", label: "Purchases & POs", perm: "PURCHASES", icon: Truck },
  { to: "/app/suppliers", label: "Suppliers", perm: "SUPPLIERS", icon: Store },
  { to: "/app/customers", label: "Customers", perm: "CUSTOMERS", icon: Users },
  { to: "/app/reports", label: "Reports", perm: "REPORTS", icon: BarChart3 },
  { to: "/app/ai-search", label: "AI Semantic Search", perm: "AI_TOOLS", icon: Sparkles },
  { to: "/app/ai-assistant", label: "AI Assistant", perm: "AI_TOOLS", icon: Bot },
  { to: "/app/automation", label: "AI Restock", perm: "AI_TOOLS", icon: Activity },
  { to: "/app/integrations", label: "Chatwoot · WAHA · n8n", perm: "ORDERS", icon: MessageSquare },
  { to: "/app/staff", label: "Staff & Branches", perm: "STAFF", icon: Shield },
  { to: "/app/settings", label: "Settings", perm: "SETTINGS", icon: Settings },
];

export const PharmacyWorkspaceLayout: React.FC = () => {
  const { user, tenant, pharmacy, logout, hasPermission } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [branches, setBranches] = useState<any[]>([]);
  const [selectedBranchId, setSelectedBranchId] = useState<string>(user?.branchId || "");
  const [collapsed, setCollapsed] = useState(false);

  // Live Notification Bell & Order/Rx Queue Counts
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [pendingOrdersCount, setPendingOrdersCount] = useState(0);
  const [pendingRxCount, setPendingRxCount] = useState(0);

  // Ctrl+K Quick Command Launcher
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState("");

  useEffect(() => {
    const refreshCounts = () => {
      Promise.all([
        apiRequest<{ data: any[] }>("/pharmacy/branches"),
        apiRequest<{ data: any[] }>("/pharmacy/notifications").catch(() => ({ data: [] })),
        hasPermission("ORDERS")
          ? apiRequest<{ data: any[] }>("/orders/orders").catch(() => ({ data: [] }))
          : Promise.resolve({ data: [] }),
        hasPermission("PRESCRIPTION_REVIEW")
          ? apiRequest<{ data: any[] }>("/orders/prescriptions").catch(() => ({ data: [] }))
          : Promise.resolve({ data: [] }),
      ])
        .then(([bRes, nRes, oRes, rxRes]) => {
          setBranches(bRes.data || []);
          if (!selectedBranchId && bRes.data?.length) setSelectedBranchId(bRes.data[0]._id);
          setNotifications(nRes.data || []);
          setPendingOrdersCount(
            (oRes.data || []).filter((o: any) => ["PENDING", "PRESCRIPTION_REVIEW"].includes(o.status)).length
          );
          setPendingRxCount((rxRes.data || []).filter((rx: any) => rx.status === "PENDING_REVIEW").length);
        })
        .catch(() => {});
    };
    refreshCounts();
    window.addEventListener("sehatstock:orders-updated", refreshCounts);
    return () => window.removeEventListener("sehatstock:orders-updated", refreshCounts);
  }, [location.pathname]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdOpen((prev) => !prev);
      } else if (e.key === "Escape") {
        setCmdOpen(false);
        setNotifOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const isPosMode = location.pathname.startsWith("/app/pos");
  const visibleNav = useMemo(() => NAV_ITEMS.filter((item) => hasPermission(item.perm)), [hasPermission]);
  const activeRouteMeta = visibleNav.find((n) => location.pathname.startsWith(n.to));
  const unreadNotifCount = useMemo(() => notifications.filter((n) => !n.isRead).length, [notifications]);

  const markAllNotificationsRead = () => {
    if (unreadNotifCount === 0) return;
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    apiRequest("/pharmacy/notifications/read-all", { method: "PATCH" }).catch(() => {});
  };

  const filteredCommands = visibleNav.filter((n) =>
    n.label.toLowerCase().includes(cmdQuery.toLowerCase().trim())
  );

  return (
    <div id="app-workspace" className="open">
      <header className="saas-topbar">
        <div className="saas-brand-group">
          <button
            type="button"
            onClick={() => navigate("/")}
            className="saas-logo"
            title="Return to Public Site"
          >
            <Activity className="w-4 h-4 text-[#10b981]" />
            <span>Sehat Stock</span>
          </button>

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
          {activeRouteMeta && (
            <span className="hidden 2xl:inline text-xs font-semibold" style={{ color: "var(--muted)" }}>
              / {activeRouteMeta.label}
            </span>
          )}
        </div>

        <div className="saas-controls">
          {(pendingOrdersCount > 0 || pendingRxCount > 0) && hasPermission("ORDERS") && (
            <button
              type="button"
              onClick={() => navigate("/app/orders")}
              className="saas-btn"
              style={{
                backgroundColor: "var(--warn-soft)",
                color: "var(--warn)",
                borderColor: "var(--warn)",
              }}
              title="Click to inspect prescriptions and confirm pending customer orders"
            >
              <span className="w-2 h-2 rounded-full bg-[#e11d48]" />
              <span>
                {pendingOrdersCount} Order{pendingOrdersCount === 1 ? "" : "s"} / {pendingRxCount} Rx Review
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setNotifOpen(false);
              setCmdQuery("");
              setCmdOpen(true);
            }}
            className="saas-btn saas-btn-outline"
            title="Quick Jump (Ctrl+K)"
          >
            <Search className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Quick Jump</span>
            <kbd
              className="hidden lg:inline-block px-1.5 py-0.5 text-[10px] rounded border ml-1"
              style={{ borderColor: "var(--line-strong)", backgroundColor: "var(--surface-2)" }}
            >
              Ctrl+K
            </kbd>
          </button>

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

          <div className="relative">
            <button
              type="button"
              onClick={() => {
                const opening = !notifOpen;
                setNotifOpen(opening);
                if (opening) markAllNotificationsRead();
              }}
              className="saas-btn saas-btn-outline relative"
              style={{ width: 36, padding: 0 }}
              aria-label="Notifications"
            >
              <Bell className="w-4 h-4" />
              {unreadNotifCount > 0 && (
                <span
                  className="absolute -top-1 -right-1 w-4 h-4 rounded-full text-[10px] font-bold flex items-center justify-center text-white"
                  style={{ backgroundColor: "var(--margin)" }}
                >
                  {unreadNotifCount > 9 ? "9+" : unreadNotifCount}
                </span>
              )}
            </button>

            {notifOpen && (
              <div
                className="absolute right-0 mt-2 w-80 rounded-2xl border shadow-2xl z-50 overflow-hidden"
                style={{ backgroundColor: "var(--surface)", borderColor: "var(--line-strong)" }}
              >
                <div
                  className="px-4 py-3 border-b flex items-center justify-between"
                  style={{ backgroundColor: "var(--surface-2)", borderColor: "var(--line)" }}
                >
                  <span className="text-xs font-bold">
                    Live Shift Alerts ({notifications.length})
                  </span>
                  <button type="button" onClick={() => setNotifOpen(false)} className="text-xs" style={{ color: "var(--muted)" }}>
                    Close
                  </button>
                </div>
                <div className="max-h-64 overflow-y-auto divide-y" style={{ borderColor: "var(--line)" }}>
                  {notifications.length === 0 ? (
                    <div className="p-4 text-xs text-center" style={{ color: "var(--muted)" }}>
                      All systems &amp; expiry thresholds healthy.
                    </div>
                  ) : (
                    notifications.slice(0, 6).map((n) => (
                      <div key={n._id} className="p-3 text-xs space-y-1">
                        <div className="font-bold">{n.title}</div>
                        <div style={{ color: "var(--muted)" }}>{n.message}</div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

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
              <ExternalLink className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Storefront</span>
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
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Sign Out</span>
          </button>
        </div>
      </header>

      <div className="saas-body">
        {isPosMode ? (
          <Outlet context={{ selectedBranchId }} />
        ) : (
          <div className={`admin-layout ${collapsed ? "collapsed" : ""}`}>
            <aside className="admin-sidebar">
              <div className="space-y-3">
                <div className="flex items-center justify-between px-2">
                  {!collapsed && (
                    <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-200/60">
                      Workspace Modules
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => setCollapsed((p) => !p)}
                    className="p-1.5 rounded-lg text-indigo-100/70 hover:text-white hover:bg-white/10 ml-auto"
                    title={collapsed ? "Expand Sidebar" : "Collapse Sidebar"}
                  >
                    {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
                  </button>
                </div>

                <div className="admin-nav-list">
                  {visibleNav.map((item) => {
                    const Icon = item.icon;
                    const badgeCount =
                      item.to === "/app/orders"
                        ? pendingOrdersCount
                        : item.to === "/app/prescriptions"
                        ? pendingRxCount
                        : 0;
                    return (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        title={collapsed ? item.label : undefined}
                        className={({ isActive }) => `admin-nav-btn ${isActive ? "active" : ""}`}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        {!collapsed && <span className="truncate flex-1">{item.label}</span>}
                        {!collapsed && badgeCount > 0 && (
                          <span className="px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-[#e11d48] text-white">
                            {badgeCount}
                          </span>
                        )}
                      </NavLink>
                    );
                  })}
                </div>
              </div>

              {!collapsed && (
                <div className="saas-plan-box mt-4">
                  <div style={{ fontWeight: 800, color: "#34d399", textTransform: "uppercase" }}>
                    {tenant?.status || "ACTIVE"} TENANT
                  </div>
                  <div style={{ opacity: 0.75, marginTop: 4 }}>
                    {branches.length} Branch(es) · Asia/Karachi
                  </div>
                </div>
              )}
            </aside>

            <section className="admin-content">
              <Outlet context={{ selectedBranchId }} />
            </section>
          </div>
        )}
      </div>

      {/* Ctrl+K Quick Command Modal */}
      <div className={`saas-modal-backdrop ${cmdOpen ? "open" : ""}`} onClick={() => setCmdOpen(false)}>
        <div className="saas-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 460 }}>
          <div className="flex items-center justify-between gap-2 pb-3 border-b" style={{ borderColor: "var(--line)" }}>
            <div className="flex items-center gap-2 font-bold text-sm">
              <Search className="w-4 h-4" style={{ color: "var(--accent)" }} />
              <span>Quick Command Launcher</span>
            </div>
            <button type="button" onClick={() => setCmdOpen(false)} className="p-1 rounded-lg hover:bg-[var(--surface-2)]">
              <X className="w-4 h-4" />
            </button>
          </div>

          <input
            autoFocus
            value={cmdQuery}
            onChange={(e) => setCmdQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && filteredCommands[0]) {
                navigate(filteredCommands[0].to);
                setCmdOpen(false);
              }
            }}
            placeholder="Type module name (POS, Rx, Inventory, AI, Chatwoot)..."
            className="pos-search-input mt-3 w-full"
          />

          <div className="mt-3 max-h-64 overflow-y-auto space-y-1.5">
            {filteredCommands.map((cmd) => {
              const Icon = cmd.icon;
              return (
                <button
                  key={cmd.to}
                  type="button"
                  onClick={() => {
                    navigate(cmd.to);
                    setCmdOpen(false);
                  }}
                  className="w-full px-3 py-2.5 rounded-xl flex items-center justify-between text-xs font-bold transition hover:bg-[var(--accent-soft)]"
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="w-4 h-4" style={{ color: "var(--accent)" }} />
                    {cmd.label}
                  </span>
                  <span style={{ color: "var(--muted)" }}>Jump →</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

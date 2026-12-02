import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiRequest } from "../../services/api";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../components/ToastProvider";
import { ThemeToggleButton } from "../../components/PublicLayout";

export const SuperAdminPage: React.FC = () => {
  const { user, logout } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [tab, setTab] = useState<"tenants" | "plans" | "logs">("tenants");
  const [overview, setOverview] = useState<any>(null);
  const [tenants, setTenants] = useState<any[]>([]);
  const [plans, setPlans] = useState<any[]>([]);
  const [logs, setLogs] = useState<any[]>([]);

  const loadData = async () => {
    try {
      const [ov, tn, pl, lg] = await Promise.all([
        apiRequest<{ data: any }>("/platform-admin/overview"),
        apiRequest<{ data: any[] }>("/platform-admin/tenants"),
        apiRequest<{ data: any[] }>("/platform-admin/plans"),
        apiRequest<{ data: any[] }>("/platform-admin/audit-logs"),
      ]);
      setOverview(ov.data);
      setTenants(tn.data || []);
      setPlans(pl.data || []);
      setLogs(lg.data || []);
    } catch (err: any) {
      showToast(err.message, "error");
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const updateTenantStatus = async (tenantId: string, status: "ACTIVE" | "SUSPENDED" | "TRIAL") => {
    try {
      await apiRequest(`/platform-admin/tenants/${tenantId}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      showToast(`Tenant status updated to ${status}`, "success");
      loadData();
    } catch (err: any) {
      showToast(err.message, "error");
    }
  };

  const changePlan = async (tenantId: string, planCode: string) => {
    try {
      await apiRequest(`/platform-admin/tenants/${tenantId}/subscription`, {
        method: "PATCH",
        body: JSON.stringify({ planCode, billingCycle: "MONTHLY" }),
      });
      showToast(`Subscription updated to ${planCode}`, "success");
      loadData();
    } catch (err: any) {
      showToast(err.message, "error");
    }
  };

  return (
    <div id="app-workspace" className="open">
      <header className="saas-topbar">
        <div className="saas-brand-group">
          <span className="saas-logo">Sehat Stock</span>
          <span className="badge badge-tomato">Platform Super Admin</span>
        </div>
        <div className="saas-controls">
          <ThemeToggleButton />
          <span className="text-xs font-bold">{user?.name}</span>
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
        <div className="admin-layout">
          <aside className="admin-sidebar">
            <div className="admin-nav-list">
              <button type="button" className={`admin-nav-btn ${tab === "tenants" ? "active" : ""}`} onClick={() => setTab("tenants")}>
                Pharmacy Tenants
              </button>
              <button type="button" className={`admin-nav-btn ${tab === "plans" ? "active" : ""}`} onClick={() => setTab("plans")}>
                SaaS Plans (PKR)
              </button>
              <button type="button" className={`admin-nav-btn ${tab === "logs" ? "active" : ""}`} onClick={() => setTab("logs")}>
                Platform Audit Logs
              </button>
            </div>
            <div className="saas-plan-box">
              <div style={{ fontWeight: 800, color: "var(--butter)" }}>SAAS CONTROL PLANE</div>
              <div style={{ opacity: 0.75, marginTop: 4 }}>Cross-Tenant Governance</div>
            </div>
          </aside>

          <section className="admin-content">
            <div className="admin-header-row">
              <h1 className="admin-title">SaaS Platform Administration</h1>
            </div>

            {overview && (
              <div className="kpi-grid">
                <div className="kpi-card k-butter">
                  <span className="kpi-label">Total Pharmacies</span>
                  <span className="kpi-val">{overview.totalPharmacies}</span>
                </div>
                <div className="kpi-card k-sage">
                  <span className="kpi-label">Active / Trial</span>
                  <span className="kpi-val">{overview.activePharmacies} / {overview.trialPharmacies}</span>
                </div>
                <div className="kpi-card k-pink">
                  <span className="kpi-label">Suspended</span>
                  <span className="kpi-val">{overview.suspendedPharmacies}</span>
                </div>
                <div className="kpi-card k-sky">
                  <span className="kpi-label">Monthly Recurring Revenue</span>
                  <span className="kpi-val">PKR {Number(overview.monthlyRecurringRevenuePkr || 0).toLocaleString()}</span>
                </div>
              </div>
            )}

            {tab === "tenants" && (
              <div className="panel-card">
                <h2 className="panel-title">Registered Pharmacy Businesses</h2>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Pharmacy</th>
                      <th>Owner</th>
                      <th>Branches</th>
                      <th>Subscription</th>
                      <th>Status</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tenants.map((t) => (
                      <tr key={t._id}>
                        <td>
                          <strong>{t.name}</strong>
                          <div className="text-[11px] opacity-65">/store/{t.slug}</div>
                        </td>
                        <td>
                          <div>{t.owner?.name || "—"}</div>
                          <div className="text-[11px] opacity-65">{t.owner?.email}</div>
                        </td>
                        <td>{t.branchCount}</td>
                        <td>
                          <select
                            className="mini-input"
                            value={t.subscription?.planCode || "FREE_TRIAL"}
                            onChange={(e) => changePlan(t._id, e.target.value)}
                          >
                            <option value="FREE_TRIAL">Free Trial</option>
                            <option value="STARTER">Starter</option>
                            <option value="PROFESSIONAL">Professional</option>
                            <option value="ENTERPRISE">Enterprise</option>
                          </select>
                        </td>
                        <td>
                          <span className={`badge ${t.status === "ACTIVE" ? "badge-sage" : t.status === "SUSPENDED" ? "badge-tomato" : "badge-butter"}`}>
                            {t.status}
                          </span>
                        </td>
                        <td className="flex gap-2">
                          {t.status !== "ACTIVE" && (
                            <button type="button" className="saas-btn saas-btn-sage" onClick={() => updateTenantStatus(t._id, "ACTIVE")}>
                              Activate
                            </button>
                          )}
                          {t.status !== "SUSPENDED" && (
                            <button type="button" className="saas-btn saas-btn-outline" onClick={() => updateTenantStatus(t._id, "SUSPENDED")}>
                              Suspend
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {tab === "plans" && (
              <div className="card-grid-2">
                {plans.map((p) => (
                  <div key={p._id} className="panel-card space-y-2">
                    <div className="flex justify-between items-center">
                      <strong>{p.name}</strong>
                      <span className="badge badge-butter">{p.code}</span>
                    </div>
                    <div className="text-xl font-extrabold text-[var(--margin)]">
                      PKR {Number(p.monthlyPricePkr).toLocaleString()} / mo · PKR {Number(p.annualPricePkr).toLocaleString()} / yr
                    </div>
                    <p className="text-xs opacity-75">{p.description}</p>
                    <div className="text-xs">Max Branches: {p.maxBranches} · Max Staff: {p.maxUsers}</div>
                  </div>
                ))}
              </div>
            )}

            {tab === "logs" && (
              <div className="panel-card">
                <h2 className="panel-title">Recent Platform Audit Logs</h2>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Time</th>
                      <th>Actor</th>
                      <th>Action</th>
                      <th>Resource</th>
                    </tr>
                  </thead>
                  <tbody>
                    {logs.map((l) => (
                      <tr key={l._id}>
                        <td>{new Date(l.createdAt).toLocaleString("en-PK")}</td>
                        <td>{l.actorRole || l.actorType}</td>
                        <td><span className="badge badge-sky">{l.action}</span></td>
                        <td>{l.resourceType} {l.resourceId || ""}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};

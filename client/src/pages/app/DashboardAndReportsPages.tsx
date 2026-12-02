import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from "recharts";
import { apiRequest } from "../../services/api";

const COLORS = ["var(--margin)", "var(--hl)", "#8fc6e8", "#b9c48a", "#f6a9c2"];

export const DashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const [summary, setSummary] = useState<any>(null);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [notifications, setNotifications] = useState<any[]>([]);

  useEffect(() => {
    Promise.all([
      apiRequest<{ data: any }>("/reports/summary"),
      apiRequest<{ data: any[] }>("/pos/invoices"),
      apiRequest<{ data: any[] }>("/pharmacy/notifications"),
    ])
      .then(([r, inv, notifs]) => {
        setSummary(r.data);
        setInvoices(inv.data || []);
        setNotifications(notifs.data || []);
      })
      .catch(() => {});
  }, []);

  return (
    <div className="space-y-5">
      <div className="admin-header-row">
        <h1 className="admin-title">Pharmacy Operations Overview</h1>
        <button type="button" className="saas-btn saas-btn-tomato" onClick={() => navigate("/app/pos")}>
          + New POS Sale
        </button>
      </div>

      <div className="kpi-grid">
        <div className="kpi-card k-butter">
          <span className="kpi-label">Net Revenue</span>
          <span className="kpi-val">PKR {Number(summary?.totalNetRevenue || 0).toLocaleString()}</span>
        </div>
        <div className="kpi-card k-sky">
          <span className="kpi-label">Invoices &amp; Online Orders</span>
          <span className="kpi-val">{summary?.totalInvoices || 0} / {summary?.onlineOrdersCount || 0}</span>
        </div>
        <div className="kpi-card k-pink">
          <span className="kpi-label">Low Stock Alerts</span>
          <span className="kpi-val">{summary?.lowStockCount || 0}</span>
        </div>
        <div className="kpi-card k-sage">
          <span className="kpi-label">Expiring ≤ 30d</span>
          <span className="kpi-val">{summary?.expiringSoonCount || 0}</span>
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-4">
        <div className="panel-card">
          <h2 className="panel-title">Daily Revenue Pulse (PKR)</h2>
          <div style={{ height: 220 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={summary?.recentDailySales || []}>
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="revenue" fill="var(--ink)" barSize={44} isAnimationActive={false} radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="panel-card">
          <h2 className="panel-title">Alerts &amp; Notifications</h2>
          <div className="space-y-2 max-h-56 overflow-y-auto">
            {notifications.length === 0 ? (
              <p className="text-xs opacity-60">All systems healthy.</p>
            ) : (
              notifications.map((n) => (
                <div key={n._id} className="p-2.5 rounded-lg bg-[var(--surface-2)] text-xs flex justify-between gap-2">
                  <div>
                    <strong>{n.title}</strong>
                    <div className="opacity-75">{n.message}</div>
                  </div>
                  <span className="badge badge-butter h-fit">{n.type}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      <div className="panel-card">
        <h2 className="panel-title">Recent Counter Invoices</h2>
        <table className="data-table">
          <thead>
            <tr><th>Invoice</th><th>Customer</th><th>Payment</th><th>Net Amount</th></tr>
          </thead>
          <tbody>
            {invoices.slice(0, 6).map((inv) => (
              <tr key={inv._id}>
                <td><strong>{inv.invoiceNumber}</strong></td>
                <td>{inv.customerName}</td>
                <td><span className="badge badge-sky">{inv.paymentMethod}</span></td>
                <td><strong>PKR {inv.netAmount}</strong></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export const ReportsPage: React.FC = () => {
  const [summary, setSummary] = useState<any>(null);

  useEffect(() => {
    apiRequest<{ data: any }>("/reports/summary")
      .then((res) => setSummary(res.data))
      .catch(() => {});
  }, []);

  const exportCsv = () => {
    if (!summary?.topMedicines) return;
    const rows = [
      ["Medicine", "Generic", "Units Sold", "Revenue PKR"],
      ...summary.topMedicines.map((m: any) => [m.name, m.generic, m.unitsSold, m.revenue]),
    ];
    const csv = rows.map((r) => r.join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "sehatstock-sales-report.csv";
    a.click();
  };

  return (
    <div className="space-y-5">
      <div className="admin-header-row">
        <h1 className="admin-title">Financial Analytics &amp; Reports</h1>
        <button type="button" className="saas-btn saas-btn-ink" onClick={exportCsv}>
          Export Top Medicines CSV
        </button>
      </div>

      <div className="kpi-grid">
        <div className="kpi-card k-butter">
          <span className="kpi-label">Gross Sales</span>
          <span className="kpi-val">PKR {Number(summary?.totalGrossRevenue || 0).toLocaleString()}</span>
        </div>
        <div className="kpi-card k-sage">
          <span className="kpi-label">Inventory Cost Value</span>
          <span className="kpi-val">PKR {Number(summary?.inventoryCostValuation || 0).toLocaleString()}</span>
        </div>
        <div className="kpi-card k-sky">
          <span className="kpi-label">Inventory Retail Value</span>
          <span className="kpi-val">PKR {Number(summary?.inventoryRetailValuation || 0).toLocaleString()}</span>
        </div>
        <div className="kpi-card k-pink">
          <span className="kpi-label">Discounts Given</span>
          <span className="kpi-val">PKR {Number(summary?.totalDiscounts || 0).toLocaleString()}</span>
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-4">
        <div className="panel-card">
          <h2 className="panel-title">Payment Channels Mix</h2>
          <div style={{ height: 240 }}>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={summary?.paymentMethods || []} dataKey="amount" nameKey="name" outerRadius={80} label>
                  {(summary?.paymentMethods || []).map((_: any, i: number) => (
                    <Cell key={i} fill={COLORS[i % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="panel-card">
          <h2 className="panel-title">Top Dispensed Medicines</h2>
          <table className="data-table">
            <thead><tr><th>Medicine</th><th>Units</th><th>Revenue</th></tr></thead>
            <tbody>
              {(summary?.topMedicines || []).map((m: any) => (
                <tr key={m.name}>
                  <td><strong>{m.name}</strong><div className="text-[11px] opacity-60">{m.generic}</div></td>
                  <td>{m.unitsSold}</td>
                  <td><strong>PKR {m.revenue}</strong></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

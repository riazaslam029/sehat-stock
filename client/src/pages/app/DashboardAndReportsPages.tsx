import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";
import {
  DollarSign,
  Receipt,
  TrendingUp,
  Pill,
  AlertTriangle,
  Clock,
  ShoppingCart,
  Plus,
  Truck,
  Download,
  Printer,
} from "lucide-react";
import { apiRequest } from "../../services/api";

const CHART_COLORS = ["#4f46e5", "#10b981", "#0ea5e9", "#f59e0b", "#e11d48"];

export const DashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const [summary, setSummary] = useState<any>(null);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [medicinesCount, setMedicinesCount] = useState<number>(0);
  const [previewInvoice, setPreviewInvoice] = useState<any>(null);

  useEffect(() => {
    Promise.all([
      apiRequest<{ data: any }>("/reports/summary"),
      apiRequest<{ data: any[] }>("/pos/invoices"),
      apiRequest<{ data: any[] }>("/pharmacy/notifications"),
      apiRequest<{ data: any[] }>("/medicines").catch(() => ({ data: [] })),
    ])
      .then(([r, inv, notifs, meds]) => {
        setSummary(r.data);
        setInvoices(inv.data || []);
        setNotifications(notifs.data || []);
        setMedicinesCount((meds.data || []).length);
      })
      .catch(() => {});
  }, []);

  const netRevenue = Number(summary?.totalNetRevenue || 0);
  const retailVal = Number(summary?.inventoryRetailValuation || 0);
  const costVal = Number(summary?.inventoryCostValuation || 0);
  const estMargin = retailVal > costVal ? retailVal - costVal : Math.round(netRevenue * 0.22);

  return (
    <div className="space-y-6">
      <div className="admin-header-row">
        <div>
          <h1 className="admin-title">Pharmacy Operations Overview</h1>
          <p className="text-xs mt-1" style={{ color: "var(--muted)" }}>
            Real-time FEFO counter telemetry, inventory valuation &amp; alerts
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="saas-btn saas-btn-tomato" onClick={() => navigate("/app/pos")}>
            <ShoppingCart className="w-3.5 h-3.5" /> New POS Sale
          </button>
          <button type="button" className="saas-btn saas-btn-outline" onClick={() => navigate("/app/medicines")}>
            <Plus className="w-3.5 h-3.5" /> Medicines
          </button>
          <button type="button" className="saas-btn saas-btn-outline" onClick={() => navigate("/app/purchases")}>
            <Truck className="w-3.5 h-3.5" /> Purchases
          </button>
        </div>
      </div>

      {/* 6-Card Executive KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        <div className="kpi-card k-butter">
          <div className="flex items-center justify-between">
            <span className="kpi-label">Net Revenue</span>
            <DollarSign className="w-4 h-4" style={{ color: "var(--accent)" }} />
          </div>
          <span className="kpi-val">PKR {netRevenue.toLocaleString()}</span>
        </div>

        <div className="kpi-card k-sky">
          <div className="flex items-center justify-between">
            <span className="kpi-label">Invoices / Online</span>
            <Receipt className="w-4 h-4" style={{ color: "var(--info)" }} />
          </div>
          <span className="kpi-val">
            {summary?.totalInvoices || 0} / {summary?.onlineOrdersCount || 0}
          </span>
        </div>

        <div className="kpi-card k-sage">
          <div className="flex items-center justify-between">
            <span className="kpi-label">Stock Margin</span>
            <TrendingUp className="w-4 h-4" style={{ color: "var(--ok)" }} />
          </div>
          <span className="kpi-val">PKR {estMargin.toLocaleString()}</span>
        </div>

        <div className="kpi-card k-butter">
          <div className="flex items-center justify-between">
            <span className="kpi-label">Active SKUs</span>
            <Pill className="w-4 h-4" style={{ color: "var(--accent)" }} />
          </div>
          <span className="kpi-val">{medicinesCount || summary?.topMedicines?.length || 0}</span>
        </div>

        <div className="kpi-card k-pink">
          <div className="flex items-center justify-between">
            <span className="kpi-label">Low Stock Alerts</span>
            <AlertTriangle className="w-4 h-4" style={{ color: "var(--warn)" }} />
          </div>
          <span className="kpi-val">{summary?.lowStockCount || 0}</span>
        </div>

        <div className="kpi-card k-pink">
          <div className="flex items-center justify-between">
            <span className="kpi-label">Expiring ≤ 30d</span>
            <Clock className="w-4 h-4" style={{ color: "var(--margin)" }} />
          </div>
          <span className="kpi-val">{summary?.expiringSoonCount || 0}</span>
        </div>
      </div>

      {/* Charts Row: Daily Trend + Payment Channel Mix */}
      <div className="grid lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 panel-card">
          <div className="flex items-center justify-between mb-3">
            <h2 className="panel-title m-0">Daily Revenue Trend (PKR)</h2>
            <span className="badge badge-butter">Live Sales</span>
          </div>
          <div style={{ height: 240 }}>
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={summary?.recentDailySales || []}>
                <defs>
                  <linearGradient id="indigoPulse" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#4f46e5" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#4f46e5" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: "var(--muted)" }} />
                <YAxis tick={{ fontSize: 11, fill: "var(--muted)" }} />
                <Tooltip />
                <Area
                  type="monotone"
                  dataKey="revenue"
                  stroke="#4f46e5"
                  fill="url(#indigoPulse)"
                  strokeWidth={2.5}
                  name="Revenue (PKR)"
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 panel-card">
          <div className="flex items-center justify-between mb-3">
            <h2 className="panel-title m-0">Payment Channels Mix</h2>
            <span className="badge badge-sage">All Methods</span>
          </div>
          <div style={{ height: 240 }}>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={summary?.paymentMethods || []}
                  dataKey="amount"
                  nameKey="name"
                  innerRadius={52}
                  outerRadius={82}
                  paddingAngle={3}
                  isAnimationActive={false}
                >
                  {(summary?.paymentMethods || []).map((_: any, i: number) => (
                    <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip formatter={(v: any) => `PKR ${Number(v).toLocaleString()}`} />
                <Legend wrapperStyle={{ fontSize: "11px" }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Bottom Row: Invoices + Shift Alerts */}
      <div className="grid lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 panel-card">
          <div className="flex justify-between items-center mb-3">
            <h2 className="panel-title m-0">Recent Counter Invoices</h2>
            <button
              type="button"
              onClick={() => navigate("/app/sales")}
              className="text-xs font-bold hover:underline"
              style={{ color: "var(--accent)" }}
            >
              View Ledger →
            </button>
          </div>
          <table className="data-table">
            <thead>
              <tr>
                <th>Invoice</th>
                <th>Customer</th>
                <th>Payment</th>
                <th>Net Amount</th>
                <th style={{ textAlign: "right" }}>Receipt</th>
              </tr>
            </thead>
            <tbody>
              {invoices.slice(0, 6).map((inv) => (
                <tr key={inv._id}>
                  <td><strong>{inv.invoiceNumber}</strong></td>
                  <td>{inv.customerName}</td>
                  <td><span className="badge badge-sky">{inv.paymentMethod}</span></td>
                  <td><strong>PKR {Number(inv.netAmount || 0).toLocaleString()}</strong></td>
                  <td style={{ textAlign: "right" }}>
                    <button
                      type="button"
                      onClick={() => setPreviewInvoice(inv)}
                      className="text-xs font-bold inline-flex items-center gap-1 hover:underline"
                      style={{ color: "var(--accent)" }}
                    >
                      <Printer className="w-3.5 h-3.5" /> 80mm
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="lg:col-span-5 panel-card">
          <div className="flex justify-between items-center mb-3">
            <h2 className="panel-title m-0">Alerts &amp; Expiry Intelligence</h2>
            <button
              type="button"
              onClick={() => navigate("/app/inventory")}
              className="text-xs font-bold hover:underline"
              style={{ color: "var(--accent)" }}
            >
              Manage Stock →
            </button>
          </div>
          <div className="space-y-2.5 max-h-64 overflow-y-auto">
            {notifications.length === 0 ? (
              <p className="text-xs" style={{ color: "var(--muted)" }}>All batches and stock levels look healthy.</p>
            ) : (
              notifications.map((n) => (
                <div
                  key={n._id}
                  className="p-3 rounded-xl border text-xs flex justify-between items-start gap-2"
                  style={{ backgroundColor: "var(--surface-2)", borderColor: "var(--line)" }}
                >
                  <div>
                    <strong>{n.title}</strong>
                    <div className="mt-0.5" style={{ color: "var(--muted)" }}>{n.message}</div>
                  </div>
                  <span className="badge badge-butter">{n.type}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* 80mm Receipt Preview Modal from Dashboard */}
      {previewInvoice && (
        <div className="saas-modal-backdrop open" onClick={() => setPreviewInvoice(null)}>
          <div className="saas-modal" style={{ maxWidth: 380 }} onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-between items-center">
              <h3 className="panel-title m-0">80mm Thermal Receipt</h3>
              <button type="button" className="saas-btn saas-btn-outline" style={{ height: 30 }} onClick={() => setPreviewInvoice(null)}>
                Close
              </button>
            </div>
            <div className="receipt-paper">
              <div style={{ textAlign: "center", fontWeight: 800, fontSize: 15 }}>SEHAT STOCK PHARMACY</div>
              <div style={{ textAlign: "center", marginBottom: 8 }}>
                {previewInvoice.invoiceNumber} · {new Date(previewInvoice.createdAt).toLocaleString("en-PK")}
              </div>
              <div>Patient: {previewInvoice.customerName}</div>
              <div>Method: {previewInvoice.paymentMethod}</div>
              <hr style={{ border: "none", borderTop: "1px dashed #64748b", margin: "8px 0" }} />
              <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700, fontSize: 14 }}>
                <span>NET TOTAL</span>
                <span>PKR {Number(previewInvoice.netAmount || 0).toLocaleString()}</span>
              </div>
            </div>
            <button type="button" className="saas-btn saas-btn-tomato w-full" onClick={() => window.print()}>
              <Printer className="w-4 h-4" /> Print 80mm Receipt
            </button>
          </div>
        </div>
      )}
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
        <div className="flex gap-2">
          <button type="button" className="saas-btn saas-btn-outline" onClick={() => window.print()}>
            <Printer className="w-3.5 h-3.5" /> Print Summary
          </button>
          <button type="button" className="saas-btn saas-btn-tomato" onClick={exportCsv}>
            <Download className="w-3.5 h-3.5" /> Export Top Medicines CSV
          </button>
        </div>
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

      <div className="grid lg:grid-cols-2 gap-5">
        <div className="panel-card">
          <h2 className="panel-title">Daily Revenue Breakdown</h2>
          <div style={{ height: 240 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={summary?.recentDailySales || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="revenue" fill="#4f46e5" barSize={38} radius={[6, 6, 0, 0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="panel-card">
          <h2 className="panel-title">Top Dispensed Medicines</h2>
          <table className="data-table">
            <thead>
              <tr><th>Medicine</th><th>Units</th><th>Revenue</th></tr>
            </thead>
            <tbody>
              {(summary?.topMedicines || []).map((m: any) => (
                <tr key={m.name}>
                  <td><strong>{m.name}</strong><div className="text-[11px]" style={{ color: "var(--muted)" }}>{m.generic}</div></td>
                  <td>{m.unitsSold}</td>
                  <td><strong>PKR {Number(m.revenue || 0).toLocaleString()}</strong></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

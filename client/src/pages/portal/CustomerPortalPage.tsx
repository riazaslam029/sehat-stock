import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { PublicLayout } from "../../components/PublicLayout";
import { ChatwootWidget } from "../../components/ChatwootWidget";
import { apiRequest } from "../../services/api";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../components/ToastProvider";

export const CustomerPortalPage: React.FC = () => {
  const { user, logout } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [tab, setTab] = useState<"orders" | "prescriptions" | "addresses" | "support" | "notifications" | "profile">("orders");
  const [profile, setProfile] = useState<any>(null);
  const [orders, setOrders] = useState<any[]>([]);
  const [prescriptions, setPrescriptions] = useState<any[]>([]);
  const [tickets, setTickets] = useState<any[]>([]);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [addrForm, setAddrForm] = useState({ label: "Home", recipientName: "", phone: "", street: "", city: "Lahore" });
  const [supportForm, setSupportForm] = useState({ subject: "", message: "", escalate: false });

  const loadAll = async () => {
    try {
      const [pRes, oRes, rxRes, tRes, nRes] = await Promise.all([
        apiRequest<{ data: any }>("/customer/profile"),
        apiRequest<{ data: any[] }>("/customer/orders"),
        apiRequest<{ data: any[] }>("/customer/prescriptions"),
        apiRequest<{ data: any[] }>("/integrations/chatwoot/my-tickets"),
        apiRequest<{ data: any[] }>("/customer/notifications"),
      ]);
      setProfile(pRes.data);
      setOrders(oRes.data || []);
      setPrescriptions(rxRes.data || []);
      setTickets(tRes.data || []);
      setNotifications(nRes.data || []);
    } catch (err: any) {
      showToast(err.message || "Failed to load portal data", "error");
    }
  };

  useEffect(() => {
    if (user?.actorType === "CUSTOMER") loadAll();
  }, [user]);

  const cancelOrder = async (id: string) => {
    try {
      await apiRequest(`/customer/orders/${id}/cancel`, { method: "POST", body: JSON.stringify({ reason: "Cancelled by customer" }) });
      showToast("Order cancelled", "success");
      loadAll();
    } catch (err: any) {
      showToast(err.message, "error");
    }
  };

  const addAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest("/customer/addresses", { method: "POST", body: JSON.stringify(addrForm) });
      setAddrForm({ label: "Home", recipientName: "", phone: "", street: "", city: "Lahore" });
      showToast("Address saved", "success");
      loadAll();
    } catch (err: any) {
      showToast(err.message, "error");
    }
  };

  const sendSupport = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<{ data: { escalated: boolean; escalationReason?: string } }>(
        "/integrations/chatwoot/support",
        { method: "POST", body: JSON.stringify(supportForm) }
      );
      setSupportForm({ subject: "", message: "", escalate: false });
      showToast(
        res.data.escalated
          ? `Escalated to licensed pharmacist/human agent: ${res.data.escalationReason}`
          : "Support message sent!",
        "success"
      );
      loadAll();
    } catch (err: any) {
      showToast(err.message, "error");
    }
  };

  const activeOrders = orders.filter((o) => !["DELIVERED", "CANCELLED", "REJECTED"].includes(o.status));

  return (
    <PublicLayout>
      <ChatwootWidget pharmacySlug={profile?.pharmacy?.slug} />
      <div className="max-w-7xl mx-auto px-4 py-8 space-y-6">
        <div className="panel-card flex flex-col sm:flex-row justify-between gap-4 items-start sm:items-center">
          <div>
            <span className="badge badge-sky">Customer Portal</span>
            <h1 className="text-2xl font-extrabold uppercase mt-1">
              Welcome, {profile?.customer?.name || user?.name}
            </h1>
            <p className="text-xs text-[var(--ink)]/70">
              Saved Pharmacy: <strong>{profile?.pharmacy?.name || "—"}</strong> · {profile?.pharmacy?.phone}
            </p>
          </div>
          <div className="flex gap-2 flex-wrap">
            {profile?.pharmacy?.slug && (
              <Link to={`/store/${profile.pharmacy.slug}`} className="saas-btn saas-btn-tomato">
                + Browse Storefront
              </Link>
            )}
            <button
              type="button"
              onClick={async () => {
                await logout();
                navigate("/");
              }}
              className="saas-btn saas-btn-outline"
            >
              Sign Out
            </button>
          </div>
        </div>

        {/* KPIs */}
        <div className="kpi-grid">
          <div className="kpi-card k-butter">
            <span className="kpi-label">Active Orders</span>
            <span className="kpi-val">{activeOrders.length}</span>
          </div>
          <div className="kpi-card k-sky">
            <span className="kpi-label">Total Orders</span>
            <span className="kpi-val">{orders.length}</span>
          </div>
          <div className="kpi-card k-sage">
            <span className="kpi-label">Prescriptions</span>
            <span className="kpi-val">{prescriptions.length}</span>
          </div>
          <div className="kpi-card k-pink">
            <span className="kpi-label">Support Threads</span>
            <span className="kpi-val">{tickets.length}</span>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex gap-2 flex-wrap">
          {(["orders", "prescriptions", "addresses", "support", "notifications", "profile"] as const).map((t) => {
            const unreadCount = t === "notifications" ? notifications.filter((n) => !n.isRead).length : 0;
            return (
              <button
                key={t}
                type="button"
                onClick={() => {
                  setTab(t);
                  if (t === "notifications" && unreadCount > 0) {
                    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
                    apiRequest("/customer/notifications/read-all", { method: "PATCH" }).catch(() => {});
                  }
                }}
                className={`cat-pill uppercase ${tab === t ? "active" : ""}`}
              >
                {t}
                {unreadCount > 0 && (
                  <span className="ml-1.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-[#e11d48] text-white">
                    {unreadCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {tab === "orders" && (
          <div className="space-y-4">
            {orders.length === 0 ? (
              <div className="panel-card text-sm text-[var(--ink)]/65">No orders placed yet.</div>
            ) : (
              orders.map((o) => (
                <div key={o._id} className="panel-card space-y-3">
                  <div className="flex flex-wrap justify-between items-center gap-2">
                    <div>
                      <strong className="text-base">{o.orderNumber}</strong>
                      <div className="text-xs text-[var(--ink)]/65">
                        {o.fulfillmentType} · {o.paymentMethod} · {new Date(o.createdAt).toLocaleString("en-PK")}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="badge badge-butter">{o.status.replace(/_/g, " ")}</span>
                      <strong className="text-[var(--margin)]">PKR {o.totalAmount}</strong>
                      {["PENDING", "PRESCRIPTION_REVIEW"].includes(o.status) && (
                        <button type="button" onClick={() => cancelOrder(o._id)} className="saas-btn saas-btn-outline">
                          Cancel
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="text-xs space-y-1 bg-[var(--surface-2)] p-3 rounded-lg">
                    {(o.items || []).map((it: any) => (
                      <div key={it._id} className="flex justify-between">
                        <span>{it.medicineName} × {it.quantity}</span>
                        <span>PKR {it.totalPrice}</span>
                      </div>
                    ))}
                  </div>
                  <div className="flex gap-2 flex-wrap text-[11px]">
                    {(o.statusHistory || []).map((h: any, idx: number) => (
                      <span key={idx} className="badge badge-sky">
                        {h.status} · {new Date(h.timestamp).toLocaleTimeString("en-PK")}
                      </span>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {tab === "prescriptions" && (
          <div className="panel-card">
            <h2 className="panel-title">Uploaded Prescriptions</h2>
            <table className="data-table">
              <thead>
                <tr>
                  <th>File</th>
                  <th>Uploaded</th>
                  <th>Status</th>
                  <th>Reviewed By</th>
                  <th>Notes</th>
                </tr>
              </thead>
              <tbody>
                {prescriptions.map((rx) => (
                  <tr key={rx._id}>
                    <td><strong>{rx.originalName}</strong></td>
                    <td>{new Date(rx.createdAt).toLocaleDateString("en-PK")}</td>
                    <td><span className={`badge ${rx.status === "APPROVED" ? "badge-sage" : rx.status === "REJECTED" ? "badge-tomato" : "badge-butter"}`}>{rx.status}</span></td>
                    <td>{rx.reviewedByName || "Pending Pharmacist"}</td>
                    <td>{rx.reviewNotes || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === "addresses" && (
          <div className="grid md:grid-cols-2 gap-6">
            <div className="panel-card space-y-3">
              <h2 className="panel-title">Saved Delivery Addresses</h2>
              {(profile?.customer?.addresses || []).map((a: any) => (
                <div key={a._id} className="p-3 rounded-lg bg-[var(--surface-2)] flex justify-between items-start text-xs">
                  <div>
                    <strong>{a.label} — {a.recipientName}</strong>
                    <div>{a.street}, {a.city}</div>
                    <div>{a.phone}</div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await apiRequest(`/customer/addresses/${a._id}`, { method: "DELETE" });
                      loadAll();
                    }}
                    className="text-[var(--margin)] font-bold"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
            <form onSubmit={addAddress} className="panel-card space-y-3">
              <h2 className="panel-title">Add New Address</h2>
              <input className="mini-input" required placeholder="Label (Home / Office)" value={addrForm.label} onChange={(e) => setAddrForm({ ...addrForm, label: e.target.value })} />
              <input className="mini-input" required placeholder="Recipient Name" value={addrForm.recipientName} onChange={(e) => setAddrForm({ ...addrForm, recipientName: e.target.value })} />
              <input className="mini-input" required placeholder="Phone (+92 3xx ...)" value={addrForm.phone} onChange={(e) => setAddrForm({ ...addrForm, phone: e.target.value })} />
              <input className="mini-input" required placeholder="Street Address" value={addrForm.street} onChange={(e) => setAddrForm({ ...addrForm, street: e.target.value })} />
              <input className="mini-input" required placeholder="City" value={addrForm.city} onChange={(e) => setAddrForm({ ...addrForm, city: e.target.value })} />
              <button type="submit" className="saas-btn saas-btn-tomato w-full">Save Address</button>
            </form>
          </div>
        )}

        {tab === "support" && (
          <div className="grid md:grid-cols-2 gap-6">
            <form onSubmit={sendSupport} className="panel-card space-y-3">
              <h2 className="panel-title">Message Pharmacy Support (Chatwoot Bridge)</h2>
              <p className="text-xs text-[var(--ink)]/70">
                Queries about dosage, pregnancy, drug interactions, or emergencies automatically escalate to a licensed pharmacist.
              </p>
              <input className="mini-input" required placeholder="Subject (e.g. Order inquiry)" value={supportForm.subject} onChange={(e) => setSupportForm({ ...supportForm, subject: e.target.value })} />
              <textarea className="mini-input h-28 py-2" required placeholder="How can we help?" value={supportForm.message} onChange={(e) => setSupportForm({ ...supportForm, message: e.target.value })} />
              <label className="flex items-center gap-2 text-xs font-bold">
                <input type="checkbox" checked={supportForm.escalate} onChange={(e) => setSupportForm({ ...supportForm, escalate: e.target.checked })} />
                Request human pharmacist / support agent
              </label>
              <button type="submit" className="saas-btn saas-btn-tomato w-full">Send Support Message</button>
            </form>

            <div className="panel-card space-y-3">
              <h2 className="panel-title">Your Conversations</h2>
              {tickets.map((t) => (
                <div key={t._id} className="p-3 rounded-lg bg-[var(--surface-2)] space-y-2 text-xs">
                  <div className="flex justify-between items-center">
                    <strong>{t.subject}</strong>
                    <span className={`badge ${t.status === "ESCALATED" ? "badge-tomato" : "badge-sage"}`}>{t.status}</span>
                  </div>
                  {(t.messages || []).map((m: any, idx: number) => (
                    <div
                      key={idx}
                      className="p-2 rounded border"
                      style={{ backgroundColor: "var(--surface)", borderColor: "var(--line)" }}
                    >
                      <span className="font-bold">{m.senderName}:</span> {m.body}
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === "notifications" && (
          <div className="panel-card space-y-2">
            <h2 className="panel-title">Notifications</h2>
            {notifications.length === 0 ? (
              <p className="text-xs text-[var(--ink)]/60">No notifications yet.</p>
            ) : (
              notifications.map((n) => (
                <div key={n._id} className="p-3 rounded-lg bg-[var(--surface-2)] text-xs flex justify-between">
                  <div>
                    <strong>{n.title}</strong>
                    <div>{n.message}</div>
                  </div>
                  <span className="text-[var(--ink)]/50">{new Date(n.createdAt).toLocaleString("en-PK")}</span>
                </div>
              ))
            )}
          </div>
        )}

        {tab === "profile" && (
          <div className="panel-card max-w-lg space-y-3">
            <h2 className="panel-title">Account Profile</h2>
            <div className="text-xs space-y-1">
              <div><strong>Name:</strong> {profile?.customer?.name}</div>
              <div><strong>Email:</strong> {profile?.customer?.email}</div>
              <div><strong>Phone:</strong> {profile?.customer?.phone}</div>
              <div><strong>WhatsApp Notifications:</strong> {profile?.customer?.whatsappOptIn ? "Opted In" : "Opted Out"}</div>
            </div>
          </div>
        )}
      </div>
    </PublicLayout>
  );
};

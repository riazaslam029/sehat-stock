import React, { useEffect, useState } from "react";
import { apiRequest } from "../../services/api";
import { useToast } from "../../components/ToastProvider";

export const OnlineOrdersPage: React.FC = () => {
  const { showToast } = useToast();
  const [orders, setOrders] = useState<any[]>([]);

  const load = () => {
    apiRequest<{ data: any[] }>("/orders/orders")
      .then((res) => setOrders(res.data || []))
      .catch(() => {});
  };

  useEffect(() => {
    load();
  }, []);

  const updateStatus = async (id: string, status: string) => {
    try {
      await apiRequest(`/orders/orders/${id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      showToast(`Order updated to ${status}`, "success");
      load();
    } catch (err: any) {
      showToast(err.message, "error");
    }
  };

  return (
    <div className="space-y-4">
      <div className="admin-header-row">
        <h1 className="admin-title">Online Customer Orders</h1>
      </div>
      <div className="space-y-3">
        {orders.map((o) => (
          <div key={o._id} className="panel-card space-y-3">
            <div className="flex flex-wrap justify-between items-center gap-2">
              <div>
                <strong>{o.orderNumber}</strong> · {o.customerId?.name || "Customer"} ({o.customerId?.phone})
                <div className="text-xs opacity-65">
                  {o.fulfillmentType} · {o.paymentMethod} · Rx: {o.prescriptionStatus}
                </div>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="badge badge-butter">{o.status}</span>
                <strong>PKR {o.totalAmount}</strong>
                {["PENDING", "PRESCRIPTION_REVIEW"].includes(o.status) && (
                  <button type="button" className="saas-btn saas-btn-sage" style={{ height: 30 }} onClick={() => updateStatus(o._id, "ACCEPTED")}>
                    Accept (FEFO)
                  </button>
                )}
                {o.status === "ACCEPTED" && (
                  <button type="button" className="saas-btn saas-btn-outline" style={{ height: 30 }} onClick={() => updateStatus(o._id, "PREPARING")}>
                    Mark Preparing
                  </button>
                )}
                {o.status === "PREPARING" && (
                  <button
                    type="button"
                    className="saas-btn saas-btn-tomato"
                    style={{ height: 30 }}
                    onClick={() => updateStatus(o._id, o.fulfillmentType === "PICKUP" ? "READY_FOR_PICKUP" : "OUT_FOR_DELIVERY")}
                  >
                    {o.fulfillmentType === "PICKUP" ? "Ready for Pickup" : "Dispatch Delivery"}
                  </button>
                )}
                {["READY_FOR_PICKUP", "OUT_FOR_DELIVERY"].includes(o.status) && (
                  <button type="button" className="saas-btn saas-btn-ink" style={{ height: 30 }} onClick={() => updateStatus(o._id, "DELIVERED")}>
                    Mark Delivered
                  </button>
                )}
              </div>
            </div>
            <div className="text-xs bg-[var(--surface-2)] p-2.5 rounded-lg">
              {(o.items || []).map((it: any) => (
                <div key={it._id}>{it.medicineName} × {it.quantity} — PKR {it.totalPrice}</div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export const PrescriptionsPage: React.FC = () => {
  const { showToast } = useToast();
  const [list, setList] = useState<any[]>([]);
  const [notes, setNotes] = useState<Record<string, string>>({});

  const load = () => {
    apiRequest<{ data: any[] }>("/orders/prescriptions")
      .then((res) => setList(res.data || []))
      .catch(() => {});
  };

  useEffect(() => {
    load();
  }, []);

  const review = async (id: string, decision: "APPROVED" | "REJECTED") => {
    try {
      await apiRequest(`/orders/prescriptions/${id}/review`, {
        method: "POST",
        body: JSON.stringify({ decision, reviewNotes: notes[id] || "" }),
      });
      showToast(`Prescription ${decision.toLowerCase()}`, "success");
      load();
    } catch (err: any) {
      showToast(err.message, "error");
    }
  };

  return (
    <div className="space-y-4">
      <div className="admin-header-row">
        <h1 className="admin-title">Pharmacist Prescription Verification</h1>
      </div>
      <div className="space-y-3">
        {list.length === 0 ? (
          <div className="panel-card text-sm opacity-65">No prescriptions uploaded yet.</div>
        ) : (
          list.map((rx) => (
            <div key={rx._id} className="panel-card space-y-3">
              <div className="flex flex-wrap justify-between items-center gap-2">
                <div>
                  <strong>{rx.originalName}</strong> · Patient: {rx.customerId?.name} ({rx.customerId?.phone})
                  <div className="text-xs opacity-65">
                    Order: {rx.orderId?.orderNumber || "Unlinked"} · Uploaded {new Date(rx.createdAt).toLocaleString("en-PK")}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`badge ${rx.status === "APPROVED" ? "badge-sage" : rx.status === "REJECTED" ? "badge-tomato" : "badge-butter"}`}>
                    {rx.status}
                  </span>
                  <a
                    href={`/api/orders/prescriptions/${rx._id}/file`}
                    target="_blank"
                    rel="noreferrer"
                    className="saas-btn saas-btn-outline"
                    style={{ height: 30 }}
                  >
                    View Private File
                  </a>
                </div>
              </div>
              {rx.status === "PENDING_REVIEW" && (
                <div className="flex flex-wrap gap-2 items-center">
                  <input
                    className="mini-input flex-1"
                    placeholder="Pharmacist verification notes..."
                    value={notes[rx._id] || ""}
                    onChange={(e) => setNotes({ ...notes, [rx._id]: e.target.value })}
                  />
                  <button type="button" className="saas-btn saas-btn-sage" onClick={() => review(rx._id, "APPROVED")}>
                    Approve Rx
                  </button>
                  <button type="button" className="saas-btn saas-btn-tomato" onClick={() => review(rx._id, "REJECTED")}>
                    Reject Rx
                  </button>
                </div>
              )}
              {rx.reviewedByName && (
                <div className="text-xs opacity-75">
                  Reviewed by <strong>{rx.reviewedByName}</strong> at {new Date(rx.reviewedAt).toLocaleString("en-PK")}
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
};

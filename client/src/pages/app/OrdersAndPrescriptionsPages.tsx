import React, { useEffect, useMemo, useState } from "react";
import { FileCheck2, Eye, CheckCircle2, XCircle, Truck, PackageCheck, X, Clock, AlertTriangle } from "lucide-react";
import { apiRequest } from "../../services/api";
import { useToast } from "../../components/ToastProvider";

interface RxPreviewState {
  title: string;
  subtitle: string;
  mimeType: string;
  blobUrl: string;
}

async function openAuthenticatedRxPreview(
  apiPath: string,
  title: string,
  subtitle: string
): Promise<RxPreviewState> {
  const token = localStorage.getItem("sehatstock_token");
  const base = import.meta.env.VITE_API_URL || "/api";
  const res = await fetch(`${base}${apiPath}`, {
    credentials: "include",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) {
    throw new Error(`Unable to open prescription file (HTTP ${res.status})`);
  }
  const blob = await res.blob();
  const blobUrl = URL.createObjectURL(blob);
  return { title, subtitle, mimeType: blob.type || "image/png", blobUrl };
}

const RxViewerModal: React.FC<{ preview: RxPreviewState | null; onClose: () => void }> = ({ preview, onClose }) => {
  if (!preview) return null;
  const isPdf = preview.mimeType.includes("pdf");

  return (
    <div className="saas-modal-backdrop open" onClick={onClose}>
      <div className="saas-modal" style={{ maxWidth: 680 }} onClick={(e) => e.stopPropagation()}>
        <div className="flex justify-between items-start gap-3 pb-3 border-b" style={{ borderColor: "var(--line)" }}>
          <div>
            <h3 className="panel-title m-0">{preview.title}</h3>
            <p className="text-xs mt-0.5" style={{ color: "var(--muted)" }}>
              {preview.subtitle}
            </p>
          </div>
          <button type="button" onClick={onClose} className="saas-btn saas-btn-outline" style={{ height: 32, padding: "0 10px" }}>
            <X className="w-4 h-4" /> Close
          </button>
        </div>

        <div className="mt-4 rounded-xl border overflow-hidden flex items-center justify-center bg-slate-950/5 min-h-[320px] max-h-[65vh]" style={{ borderColor: "var(--line)" }}>
          {isPdf ? (
            <iframe src={preview.blobUrl} title={preview.title} className="w-full h-[60vh] border-0" />
          ) : (
            <img src={preview.blobUrl} alt={preview.title} className="max-w-full max-h-[62vh] object-contain" />
          )}
        </div>

        <div className="mt-4 flex justify-end gap-2">
          <a href={preview.blobUrl} download={preview.title} className="saas-btn saas-btn-outline">
            Download Copy
          </a>
          <button type="button" onClick={onClose} className="saas-btn saas-btn-ink">
            Done Inspecting
          </button>
        </div>
      </div>
    </div>
  );
};

export const OnlineOrdersPage: React.FC = () => {
  const { showToast } = useToast();
  const [orders, setOrders] = useState<any[]>([]);
  const [tab, setTab] = useState<"ALL" | "NEEDS_REVIEW" | "IN_PROGRESS" | "CLOSED">("ALL");
  const [notesMap, setNotesMap] = useState<Record<string, string>>({});
  const [riderMap, setRiderMap] = useState<Record<string, { name: string; phone: string }>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [preview, setPreview] = useState<RxPreviewState | null>(null);

  const load = () => {
    apiRequest<{ data: any[] }>("/orders/orders")
      .then((res) => setOrders(res.data || []))
      .catch(() => {});
  };

  useEffect(() => {
    load();
    return () => {
      if (preview?.blobUrl) URL.revokeObjectURL(preview.blobUrl);
    };
  }, []);

  const closePreview = () => {
    if (preview?.blobUrl) URL.revokeObjectURL(preview.blobUrl);
    setPreview(null);
  };

  const inspectRx = async (order: any) => {
    const rxId = order.prescriptionId?._id || order.prescriptionId;
    if (!rxId) return showToast("No prescription file attached to this order.", "error");
    try {
      const p = await openAuthenticatedRxPreview(
        `/orders/prescriptions/${rxId}/file`,
        order.prescriptionId?.originalName || `Rx-${order.orderNumber}`,
        `Order ${order.orderNumber} · Patient: ${order.customerId?.name || "Customer"}`
      );
      setPreview(p);
    } catch (err: any) {
      showToast(err.message || "Failed to load Rx file", "error");
    }
  };

  const pharmacistConfirm = async (orderId: string, decision: "APPROVE" | "REJECT") => {
    setBusyId(orderId);
    try {
      await apiRequest(`/orders/orders/${orderId}/pharmacist-confirm`, {
        method: "POST",
        body: JSON.stringify({
          decision,
          reviewNotes: notesMap[orderId] || "",
        }),
      });
      showToast(
        decision === "APPROVE"
          ? "Prescription approved & order confirmed with FEFO batch allocation!"
          : "Order rejected and customer notified.",
        decision === "APPROVE" ? "success" : "info"
      );
      window.dispatchEvent(new Event("sehatstock:orders-updated"));
      load();
    } catch (err: any) {
      showToast(err.message, "error");
    } finally {
      setBusyId(null);
    }
  };

  const updateStatus = async (id: string, status: string) => {
    setBusyId(id);
    try {
      const rider = riderMap[id];
      await apiRequest(`/orders/orders/${id}/status`, {
        method: "PATCH",
        body: JSON.stringify({
          status,
          note: notesMap[id] || undefined,
          riderName: rider?.name || undefined,
          riderPhone: rider?.phone || undefined,
        }),
      });
      showToast(`Order updated to ${status.replace(/_/g, " ")}`, "success");
      window.dispatchEvent(new Event("sehatstock:orders-updated"));
      load();
    } catch (err: any) {
      showToast(err.message, "error");
    } finally {
      setBusyId(null);
    }
  };

  const counts = useMemo(() => {
    const needsReview = orders.filter((o) => ["PENDING", "PRESCRIPTION_REVIEW"].includes(o.status)).length;
    const inProgress = orders.filter((o) =>
      ["ACCEPTED", "PREPARING", "READY_FOR_PICKUP", "OUT_FOR_DELIVERY"].includes(o.status)
    ).length;
    const closed = orders.filter((o) => ["DELIVERED", "CANCELLED", "REJECTED"].includes(o.status)).length;
    return { all: orders.length, needsReview, inProgress, closed };
  }, [orders]);

  const visibleOrders = useMemo(() => {
    if (tab === "NEEDS_REVIEW") return orders.filter((o) => ["PENDING", "PRESCRIPTION_REVIEW"].includes(o.status));
    if (tab === "IN_PROGRESS")
      return orders.filter((o) => ["ACCEPTED", "PREPARING", "READY_FOR_PICKUP", "OUT_FOR_DELIVERY"].includes(o.status));
    if (tab === "CLOSED") return orders.filter((o) => ["DELIVERED", "CANCELLED", "REJECTED"].includes(o.status));
    return orders;
  }, [orders, tab]);

  return (
    <div className="space-y-5">
      <div className="admin-header-row">
        <div>
          <h1 className="admin-title">Online Customer Orders &amp; Pharmacist Review</h1>
          <p className="text-xs mt-1" style={{ color: "var(--muted)" }}>
            Inspect attached patient prescriptions, confirm Rx-required orders with atomic FEFO stock allocation, and dispatch riders.
          </p>
        </div>
        <div className="flex gap-2 flex-wrap">
          {[
            { id: "ALL", label: `All (${counts.all})` },
            { id: "NEEDS_REVIEW", label: `Needs Review (${counts.needsReview})` },
            { id: "IN_PROGRESS", label: `In Fulfillment (${counts.inProgress})` },
            { id: "CLOSED", label: `Completed / Closed (${counts.closed})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as any)}
              className={`cat-pill ${tab === t.id ? "active" : ""}`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {visibleOrders.length === 0 ? (
        <div className="panel-card text-sm text-center py-8" style={{ color: "var(--muted)" }}>
          No customer orders match this filter.
        </div>
      ) : (
        <div className="space-y-4">
          {visibleOrders.map((o) => {
            const awaitingDecision = ["PENDING", "PRESCRIPTION_REVIEW"].includes(o.status);
            const hasRx = Boolean(o.prescriptionId || o.requiresPrescription);
            const rxStatus = o.prescriptionId?.status || o.prescriptionStatus;

            return (
              <div key={o._id} className="panel-card space-y-3">
                <div className="flex flex-wrap justify-between items-start gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <strong className="text-base">{o.orderNumber}</strong>
                      <span
                        className={`badge ${
                          o.status === "DELIVERED"
                            ? "badge-sage"
                            : o.status === "REJECTED" || o.status === "CANCELLED"
                            ? "badge-tomato"
                            : o.status === "PRESCRIPTION_REVIEW"
                            ? "badge-pink"
                            : "badge-butter"
                        }`}
                      >
                        {o.status.replace(/_/g, " ")}
                      </span>
                      {o.requiresPrescription && <span className="badge badge-tomato">Rx Required</span>}
                    </div>
                    <div className="text-xs" style={{ color: "var(--muted)" }}>
                      Patient: <strong>{o.customerId?.name || "Customer"}</strong> ({o.customerId?.phone || "N/A"}) ·{" "}
                      {o.branchId?.name || "Branch"} · {o.fulfillmentType} · {o.paymentMethod}
                    </div>
                    {o.deliveryAddress?.street && (
                      <div className="text-xs" style={{ color: "var(--ink-2)" }}>
                        Delivery: {o.deliveryAddress.recipientName} — {o.deliveryAddress.street}, {o.deliveryAddress.city} ({o.deliveryAddress.phone})
                      </div>
                    )}
                  </div>

                  <div className="text-right">
                    <div className="font-archivo text-lg font-extrabold" style={{ color: "var(--accent)" }}>
                      PKR {Number(o.totalAmount || 0).toLocaleString()}
                    </div>
                    <div className="text-[11px]" style={{ color: "var(--muted)" }}>
                      {new Date(o.createdAt).toLocaleString("en-PK")}
                    </div>
                  </div>
                </div>

                {/* Items List */}
                <div className="rounded-xl p-3 space-y-1.5 text-xs" style={{ backgroundColor: "var(--surface-2)" }}>
                  {(o.items || []).map((it: any) => (
                    <div key={it._id} className="flex justify-between items-center gap-2">
                      <span>
                        <strong>{it.medicineName}</strong> ({it.strength}) × {it.quantity}
                        {it.requiresPrescription && (
                          <span className="ml-2 text-[10px] font-bold uppercase" style={{ color: "var(--danger)" }}>
                            [Rx]
                          </span>
                        )}
                      </span>
                      <strong>PKR {Number(it.totalPrice || 0).toLocaleString()}</strong>
                    </div>
                  ))}
                </div>

                {/* Pharmacist Prescription Verification Panel */}
                {hasRx && (
                  <div
                    className="p-3.5 rounded-xl border flex flex-wrap items-center justify-between gap-3"
                    style={{
                      backgroundColor: rxStatus === "APPROVED" ? "var(--ok-soft)" : rxStatus === "REJECTED" ? "var(--danger-soft)" : "var(--warn-soft)",
                      borderColor: "var(--line-strong)",
                    }}
                  >
                    <div className="flex items-start gap-2.5 text-xs">
                      <FileCheck2 className="w-4 h-4 shrink-0 mt-0.5" />
                      <div>
                        <div className="font-bold">
                          Prescription Status: {rxStatus}
                          {o.prescriptionId?.originalName ? ` · ${o.prescriptionId.originalName}` : ""}
                        </div>
                        {o.prescriptionId?.reviewedByName ? (
                          <div className="opacity-80 mt-0.5">
                            Reviewed by {o.prescriptionId.reviewedByName} at{" "}
                            {new Date(o.prescriptionId.reviewedAt).toLocaleString("en-PK")}
                          </div>
                        ) : (
                          <div className="opacity-80 mt-0.5">
                            Pharmacist must inspect &amp; verify prescription before confirming FEFO stock allocation.
                          </div>
                        )}
                      </div>
                    </div>

                    {o.prescriptionId && (
                      <button
                        type="button"
                        onClick={() => inspectRx(o)}
                        className="saas-btn saas-btn-outline"
                        style={{ height: 32 }}
                      >
                        <Eye className="w-3.5 h-3.5" /> Inspect Rx File
                      </button>
                    )}
                  </div>
                )}

                {/* Pharmacist Decision / Fulfillment Controls */}
                {awaitingDecision && (
                  <div className="flex flex-wrap gap-2 items-center pt-1">
                    <input
                      className="mini-input flex-1 min-w-[220px]"
                      placeholder="Pharmacist verification notes / customer message..."
                      value={notesMap[o._id] || ""}
                      onChange={(e) => setNotesMap({ ...notesMap, [o._id]: e.target.value })}
                    />
                    <button
                      type="button"
                      disabled={busyId === o._id}
                      onClick={() => pharmacistConfirm(o._id, "APPROVE")}
                      className="saas-btn saas-btn-tomato"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {hasRx ? "Approve Rx & Confirm Order (FEFO)" : "Confirm & Accept Order (FEFO)"}
                    </button>
                    <button
                      type="button"
                      disabled={busyId === o._id}
                      onClick={() => pharmacistConfirm(o._id, "REJECT")}
                      className="saas-btn saas-btn-outline"
                      style={{ color: "var(--danger)", borderColor: "var(--danger)" }}
                    >
                      <XCircle className="w-3.5 h-3.5" /> Reject
                    </button>
                  </div>
                )}

                {o.status === "ACCEPTED" && (
                  <div className="flex flex-wrap gap-2 items-center pt-1">
                    <button type="button" disabled={busyId === o._id} className="saas-btn saas-btn-ink" onClick={() => updateStatus(o._id, "PREPARING")}>
                      <Clock className="w-3.5 h-3.5" /> Start Preparing / Packing
                    </button>
                  </div>
                )}

                {o.status === "PREPARING" && (
                  <div className="flex flex-wrap gap-2 items-center pt-1">
                    {o.fulfillmentType === "DELIVERY" && (
                      <>
                        <input
                          className="mini-input"
                          style={{ maxWidth: 180 }}
                          placeholder="Rider name (e.g. Ali)"
                          value={riderMap[o._id]?.name || ""}
                          onChange={(e) =>
                            setRiderMap({
                              ...riderMap,
                              [o._id]: { name: e.target.value, phone: riderMap[o._id]?.phone || "" },
                            })
                          }
                        />
                        <input
                          className="mini-input"
                          style={{ maxWidth: 160 }}
                          placeholder="Rider mobile"
                          value={riderMap[o._id]?.phone || ""}
                          onChange={(e) =>
                            setRiderMap({
                              ...riderMap,
                              [o._id]: { name: riderMap[o._id]?.name || "", phone: e.target.value },
                            })
                          }
                        />
                      </>
                    )}
                    <button
                      type="button"
                      disabled={busyId === o._id}
                      className="saas-btn saas-btn-tomato"
                      onClick={() =>
                        updateStatus(o._id, o.fulfillmentType === "PICKUP" ? "READY_FOR_PICKUP" : "OUT_FOR_DELIVERY")
                      }
                    >
                      <Truck className="w-3.5 h-3.5" />
                      {o.fulfillmentType === "PICKUP" ? "Mark Ready for Pickup" : "Dispatch Delivery Rider"}
                    </button>
                  </div>
                )}

                {["READY_FOR_PICKUP", "OUT_FOR_DELIVERY"].includes(o.status) && (
                  <div className="flex flex-wrap gap-2 items-center pt-1">
                    <button type="button" disabled={busyId === o._id} className="saas-btn saas-btn-sage" onClick={() => updateStatus(o._id, "DELIVERED")}>
                      <PackageCheck className="w-3.5 h-3.5" /> Mark Delivered / Paid
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <RxViewerModal preview={preview} onClose={closePreview} />
    </div>
  );
};

export const PrescriptionsPage: React.FC = () => {
  const { showToast } = useToast();
  const [list, setList] = useState<any[]>([]);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [preview, setPreview] = useState<RxPreviewState | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = () => {
    apiRequest<{ data: any[] }>("/orders/prescriptions")
      .then((res) => setList(res.data || []))
      .catch(() => {});
  };

  useEffect(() => {
    load();
    return () => {
      if (preview?.blobUrl) URL.revokeObjectURL(preview.blobUrl);
    };
  }, []);

  const closePreview = () => {
    if (preview?.blobUrl) URL.revokeObjectURL(preview.blobUrl);
    setPreview(null);
  };

  const inspectFile = async (rx: any) => {
    try {
      const p = await openAuthenticatedRxPreview(
        `/orders/prescriptions/${rx._id}/file`,
        rx.originalName,
        `Patient: ${rx.customerId?.name || "Customer"} (${rx.customerId?.phone || "N/A"})`
      );
      setPreview(p);
    } catch (err: any) {
      showToast(err.message || "Failed to load Rx preview", "error");
    }
  };

  const review = async (id: string, decision: "APPROVED" | "REJECTED") => {
    setBusyId(id);
    try {
      await apiRequest(`/orders/prescriptions/${id}/review`, {
        method: "POST",
        body: JSON.stringify({ decision, reviewNotes: notes[id] || "" }),
      });
      showToast(`Prescription ${decision.toLowerCase()}!`, "success");
      window.dispatchEvent(new Event("sehatstock:orders-updated"));
      load();
    } catch (err: any) {
      showToast(err.message, "error");
    } finally {
      setBusyId(null);
    }
  };

  const reviewAndConfirmOrder = async (rx: any) => {
    if (!rx.orderId?._id) return review(rx._id, "APPROVED");
    setBusyId(rx._id);
    try {
      await apiRequest(`/orders/orders/${rx.orderId._id}/pharmacist-confirm`, {
        method: "POST",
        body: JSON.stringify({ decision: "APPROVE", reviewNotes: notes[rx._id] || "" }),
      });
      showToast(`Prescription approved & Order ${rx.orderId.orderNumber} confirmed with FEFO stock!`, "success");
      window.dispatchEvent(new Event("sehatstock:orders-updated"));
      load();
    } catch (err: any) {
      showToast(err.message, "error");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="admin-header-row">
        <div>
          <h1 className="admin-title">Pharmacist Prescription Verification Queue</h1>
          <p className="text-xs mt-1" style={{ color: "var(--muted)" }}>
            Review private patient prescriptions and approve linked pharmacy orders for FEFO dispensing.
          </p>
        </div>
      </div>

      <div className="space-y-3">
        {list.length === 0 ? (
          <div className="panel-card text-sm text-center py-8" style={{ color: "var(--muted)" }}>
            No prescriptions uploaded yet. When a customer uploads an Rx on your storefront, it appears here for verification.
          </div>
        ) : (
          list.map((rx) => (
            <div key={rx._id} className="panel-card space-y-3">
              <div className="flex flex-wrap justify-between items-center gap-2">
                <div>
                  <strong className="text-base">{rx.originalName}</strong>
                  <div className="text-xs mt-0.5" style={{ color: "var(--muted)" }}>
                    Patient: <strong>{rx.customerId?.name}</strong> ({rx.customerId?.phone}) ·{" "}
                    {rx.doctorName ? `${rx.doctorName} · ` : ""}
                    Linked Order:{" "}
                    <strong>{rx.orderId?.orderNumber || "Standalone Upload"}</strong>
                    {rx.orderId?.totalAmount ? ` (PKR ${rx.orderId.totalAmount})` : ""}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`badge ${
                      rx.status === "APPROVED" ? "badge-sage" : rx.status === "REJECTED" ? "badge-tomato" : "badge-butter"
                    }`}
                  >
                    {rx.status}
                  </span>
                  <button
                    type="button"
                    onClick={() => inspectFile(rx)}
                    className="saas-btn saas-btn-outline"
                    style={{ height: 32 }}
                  >
                    <Eye className="w-3.5 h-3.5" /> Inspect Private File
                  </button>
                </div>
              </div>

              {rx.status === "PENDING_REVIEW" && (
                <div className="flex flex-wrap gap-2 items-center pt-1">
                  <input
                    className="mini-input flex-1 min-w-[220px]"
                    placeholder="Pharmacist verification notes (dosage verified, valid clinic script)..."
                    value={notes[rx._id] || ""}
                    onChange={(e) => setNotes({ ...notes, [rx._id]: e.target.value })}
                  />
                  {rx.orderId?._id && rx.orderId?.status === "PRESCRIPTION_REVIEW" && (
                    <button
                      type="button"
                      disabled={busyId === rx._id}
                      className="saas-btn saas-btn-tomato"
                      onClick={() => reviewAndConfirmOrder(rx)}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Approve Rx &amp; Confirm Order (FEFO)
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busyId === rx._id}
                    className="saas-btn saas-btn-sage"
                    onClick={() => review(rx._id, "APPROVED")}
                  >
                    Approve Rx Only
                  </button>
                  <button
                    type="button"
                    disabled={busyId === rx._id}
                    className="saas-btn saas-btn-outline"
                    style={{ color: "var(--danger)", borderColor: "var(--danger)" }}
                    onClick={() => review(rx._id, "REJECTED")}
                  >
                    <XCircle className="w-3.5 h-3.5" /> Reject Rx
                  </button>
                </div>
              )}

              {rx.reviewedByName && (
                <div className="text-xs flex items-center gap-1.5" style={{ color: "var(--ok)" }}>
                  <AlertTriangle className="w-3.5 h-3.5 hidden" />
                  Reviewed by <strong>{rx.reviewedByName}</strong> at {new Date(rx.reviewedAt).toLocaleString("en-PK")}
                  {rx.reviewNotes ? ` — "${rx.reviewNotes}"` : ""}
                </div>
              )}
            </div>
          ))
        )}
      </div>

      <RxViewerModal preview={preview} onClose={closePreview} />
    </div>
  );
};

import React, { useEffect, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { apiRequest } from "../../services/api";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../components/ToastProvider";

interface PosCartLine {
  medicineId: string;
  brandName: string;
  genericName: string;
  batchId: string;
  batchNumber: string;
  expiryDate: string;
  sellingPrice: number;
  quantity: number;
  maxStock: number;
}

export const PosTerminalPage: React.FC = () => {
  const { selectedBranchId } = useOutletContext<{ selectedBranchId: string }>();
  const { tenant, pharmacy } = useAuth();
  const { showToast } = useToast();

  const [catalog, setCatalog] = useState<any[]>([]);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [cart, setCart] = useState<PosCartLine[]>([]);
  const [patientName, setPatientName] = useState("");
  const [patientPhone, setPatientPhone] = useState("");
  const [rxVerified, setRxVerified] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<"CASH" | "CARD" | "JAZZCASH" | "EASYPAISA">("CASH");
  const [discountPercent, setDiscountPercent] = useState(0);
  const [tendered, setTendered] = useState("");
  const [ownerModalOpen, setOwnerModalOpen] = useState(false);
  const [ownerPassword, setOwnerPassword] = useState("");
  const [receiptData, setReceiptData] = useState<any>(null);
  const [submitting, setSubmitting] = useState(false);
  const [heldModalOpen, setHeldModalOpen] = useState(false);
  const [heldCarts, setHeldCarts] = useState<Array<{ id: string; time: string; patientName: string; items: PosCartLine[] }>>(() => {
    try {
      const saved = localStorage.getItem("sehatstock_held_carts");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem("sehatstock_held_carts", JSON.stringify(heldCarts));
    } catch {}
  }, [heldCarts]);

  const loadCatalog = async () => {
    try {
      const qs = selectedBranchId ? `?branchId=${selectedBranchId}` : "";
      const res = await apiRequest<{ data: any[] }>(`/pos/catalog${qs}`);
      setCatalog(res.data || []);
    } catch (err: any) {
      showToast(err.message || "Failed to load POS catalog", "error");
    }
  };

  useEffect(() => {
    loadCatalog();
  }, [selectedBranchId]);

  const categories = ["All", ...Array.from(new Set(catalog.map((m) => m.category)))];
  const filtered = catalog.filter((m) => {
    const matchCat = category === "All" || m.category === category;
    const q = search.toLowerCase().trim();
    const matchQ =
      !q ||
      m.brandName.toLowerCase().includes(q) ||
      m.genericName.toLowerCase().includes(q) ||
      (m.barcode && m.barcode.includes(q)) ||
      (m.sku && m.sku.toLowerCase().includes(q));
    return matchCat && matchQ;
  });

  const addToCart = (med: any) => {
    if (!med.primaryBatch || med.totalStock <= 0) {
      showToast("No unexpired stock available for this medicine.", "error");
      return;
    }
    setCart((prev) => {
      const existing = prev.find((c) => c.medicineId === med._id);
      if (existing) {
        if (existing.quantity >= med.totalStock) {
          showToast("Reached maximum available unexpired stock.", "error");
          return prev;
        }
        return prev.map((c) => (c.medicineId === med._id ? { ...c, quantity: c.quantity + 1 } : c));
      }
      return [
        ...prev,
        {
          medicineId: med._id,
          brandName: med.brandName,
          genericName: med.genericName,
          batchId: med.primaryBatch._id,
          batchNumber: med.primaryBatch.batchNumber,
          expiryDate: med.primaryBatch.expiryDate,
          sellingPrice: med.sellingPrice,
          quantity: 1,
          maxStock: med.totalStock,
        },
      ];
    });
  };

  const subtotal = cart.reduce((s, i) => s + i.sellingPrice * i.quantity, 0);
  const discountAmount = Number(((subtotal * discountPercent) / 100).toFixed(2));
  const netTotal = Number((subtotal - discountAmount).toFixed(2));
  const tenderedNum = Number(tendered || 0);
  const changeDue = tenderedNum > netTotal ? Number((tenderedNum - netTotal).toFixed(2)) : 0;

  const submitSale = async (approvalPwd?: string) => {
    if (!cart.length) return showToast("Add at least one medicine before checkout.", "error");
    setSubmitting(true);
    try {
      const res = await apiRequest<{ data: any }>("/pos/checkout", {
        method: "POST",
        body: JSON.stringify({
          branchId: selectedBranchId || undefined,
          items: cart.map((c) => ({ medicineId: c.medicineId, quantity: c.quantity })),
          discountPercent,
          ownerApprovalPassword: approvalPwd || undefined,
          paymentMethod,
          amountTendered: tenderedNum || netTotal,
          customerName: patientName || "Walk-in Patient",
          customerPhone: patientPhone || "N/A",
          rxVerified,
        }),
      });
      setOwnerModalOpen(false);
      setOwnerPassword("");
      setCart([]);
      setPatientName("");
      setPatientPhone("");
      setDiscountPercent(0);
      setTendered("");
      setReceiptData(res.data);
      showToast(`Sale completed: ${res.data.invoice.invoiceNumber}`, "success");
      loadCatalog();
    } catch (err: any) {
      if (err.code === "OWNER_AUTH_REQUIRED" || err.code === "INVALID_OWNER_AUTH") {
        setOwnerModalOpen(true);
      }
      showToast(err.message || "Sale failed", "error");
    } finally {
      setSubmitting(false);
    }
  };

  const expiryBadge = (dateStr?: string) => {
    if (!dateStr) return <span className="badge badge-pink">No Batch</span>;
    const days = Math.ceil((new Date(dateStr).getTime() - Date.now()) / 86400000);
    if (days <= 30) return <span className="badge badge-tomato">Exp {days}d</span>;
    if (days <= 120) return <span className="badge badge-butter">Exp {dateStr.slice(0, 7)}</span>;
    return <span className="badge badge-sage">FEFO OK</span>;
  };

  return (
    <div className="pos-layout">
      {/* Left Catalog */}
      <div className="pos-catalog">
        <div className="pos-search-row">
          <input
            type="text"
            className="pos-search-input"
            placeholder="Scan barcode + Enter (e.g. 8964000120012) or search medicine name, generic salt..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && search.trim()) {
                const q = search.trim().toLowerCase();
                const exact = catalog.find(
                  (m) => (m.barcode && m.barcode.toLowerCase() === q) || (m.sku && m.sku.toLowerCase() === q)
                );
                if (exact) {
                  addToCart(exact);
                  setSearch("");
                  showToast(`Barcode matched: ${exact.brandName}`, "success");
                }
              }
            }}
          />
          <button
            type="button"
            className="saas-btn saas-btn-outline"
            style={{ height: 44 }}
            onClick={() => setHeldModalOpen(true)}
          >
            Held Bills ({heldCarts.length})
          </button>
        </div>

        <div className="pos-cat-pills">
          {categories.map((c) => (
            <button
              key={c}
              type="button"
              className={`cat-pill ${category === c ? "active" : ""}`}
              onClick={() => setCategory(c)}
            >
              {c}
            </button>
          ))}
        </div>

        <div className="pos-grid">
          {filtered.map((m) => (
            <div
              key={m._id}
              className={`med-card ${m.totalStock <= 0 ? "out-of-stock" : ""}`}
              onClick={() => addToCart(m)}
            >
              <div className="med-top">
                <div>
                  <div className="med-name">{m.brandName}</div>
                  <div className="med-salt">{m.genericName} · {m.strength}</div>
                </div>
                {expiryBadge(m.primaryBatch?.expiryDate)}
              </div>
              <div>
                <div className="med-meta">
                  <span>FEFO: {m.primaryBatch?.batchNumber || "—"}</span>
                  <span>#{m.barcode || m.sku}</span>
                </div>
                <div className="med-bottom" style={{ marginTop: 8 }}>
                  <span className="med-price">PKR {m.sellingPrice}</span>
                  <span className="med-stock" style={{ color: m.totalStock < 20 ? "var(--tomato)" : "inherit" }}>
                    {m.totalStock} in stock
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Right Live Bill Cart */}
      <aside className="pos-cart">
        <div className="pos-cart-head">
          <span className="pos-cart-title">Current Bill</span>
          <button type="button" className="saas-btn saas-btn-outline" style={{ height: 28, padding: "0 10px" }} onClick={() => setCart([])}>
            Clear
          </button>
        </div>

        <div className="pos-patient-box">
          <input className="mini-input" placeholder="Patient name (Walk-in)" value={patientName} onChange={(e) => setPatientName(e.target.value)} />
          <input className="mini-input" placeholder="Phone (03xx-xxxxxxx)" value={patientPhone} onChange={(e) => setPatientPhone(e.target.value)} />
          <label className="rx-toggle-row">
            <span>Prescription (Rx) Verified</span>
            <input type="checkbox" checked={rxVerified} onChange={(e) => setRxVerified(e.target.checked)} />
          </label>
        </div>

        <div className="pos-cart-items">
          {cart.length === 0 ? (
            <div className="cart-empty">Click any medicine card to add it to the bill (FEFO automatic).</div>
          ) : (
            cart.map((c) => (
              <div key={c.medicineId} className="cart-item">
                <div className="cart-item-info">
                  <div className="cart-item-name">{c.brandName}</div>
                  <div className="cart-item-sub">
                    Batch {c.batchNumber} · PKR {c.sellingPrice} × {c.quantity} = PKR {(c.sellingPrice * c.quantity).toFixed(2)}
                  </div>
                </div>
                <div className="qty-ctrl">
                  <button
                    type="button"
                    className="qty-btn"
                    onClick={() =>
                      setCart((p) =>
                        p
                          .map((i) => (i.medicineId === c.medicineId ? { ...i, quantity: i.quantity - 1 } : i))
                          .filter((i) => i.quantity > 0)
                      )
                    }
                  >
                    -
                  </button>
                  <span style={{ fontWeight: 700, minWidth: 18, textAlign: "center" }}>{c.quantity}</span>
                  <button
                    type="button"
                    className="qty-btn"
                    onClick={() =>
                      setCart((p) =>
                        p.map((i) =>
                          i.medicineId === c.medicineId && i.quantity < i.maxStock
                            ? { ...i, quantity: i.quantity + 1 }
                            : i
                        )
                      )
                    }
                  >
                    +
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="pos-cart-footer">
          <div className="pay-methods" style={{ gridTemplateColumns: "repeat(4, 1fr)" }}>
            {(["CASH", "CARD", "JAZZCASH", "EASYPAISA"] as const).map((m) => (
              <button
                key={m}
                type="button"
                className={`pay-btn ${paymentMethod === m ? "active" : ""}`}
                onClick={() => setPaymentMethod(m)}
              >
                {m}
              </button>
            ))}
          </div>

          <div className="calc-grid">
            <div className="form-field">
              <label>Discount % (Staff max {tenant?.settings?.staffMaxDiscountPercent ?? 3}%)</label>
              <div className="flex gap-1 mb-1">
                {[0, 2, 3, 5].map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => setDiscountPercent(pct)}
                    className="px-2 py-0.5 rounded text-[11px] font-bold border"
                    style={{
                      backgroundColor: discountPercent === pct ? "var(--accent)" : "var(--surface-2)",
                      color: discountPercent === pct ? "#fff" : "var(--muted)",
                      borderColor: discountPercent === pct ? "var(--accent)" : "var(--line-strong)",
                    }}
                  >
                    {pct}%
                  </button>
                ))}
              </div>
              <input
                type="number"
                className="mini-input"
                min={0}
                max={50}
                step="0.5"
                value={discountPercent}
                onChange={(e) => setDiscountPercent(Number(e.target.value || 0))}
              />
            </div>
            <div className="form-field">
              <label>Cash Tendered (PKR)</label>
              <input
                type="number"
                className="mini-input"
                min={0}
                placeholder="0"
                value={tendered}
                onChange={(e) => setTendered(e.target.value)}
              />
            </div>
          </div>

          <div className="totals-box">
            <div className="totals-row"><span>Subtotal</span><span>PKR {subtotal.toFixed(2)}</span></div>
            <div className="totals-row"><span>Discount ({discountPercent}%)</span><span>- PKR {discountAmount.toFixed(2)}</span></div>
            <div className="totals-row grand"><span>Net Total</span><span>PKR {netTotal.toFixed(2)}</span></div>
            {tenderedNum > 0 && (
              <div className="totals-row" style={{ fontWeight: 700, color: "#2f855a" }}>
                <span>Change Due</span><span>PKR {changeDue.toFixed(2)}</span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              disabled={!cart.length}
              className="saas-btn saas-btn-outline"
              style={{ height: 44, fontSize: 12 }}
              onClick={() => {
                if (!cart.length) return;
                setHeldCarts((prev) => [
                  {
                    id: `HOLD-${Date.now()}`,
                    time: new Date().toLocaleTimeString("en-PK", { hour: "2-digit", minute: "2-digit" }),
                    patientName: patientName || "Walk-in Patient",
                    items: cart,
                  },
                  ...prev,
                ]);
                setCart([]);
                setPatientName("");
                setPatientPhone("");
                showToast("Current bill placed on hold.", "success");
              }}
            >
              Hold Bill
            </button>
            <button
              type="button"
              disabled={submitting || !cart.length}
              className="saas-btn saas-btn-tomato col-span-2"
              style={{ height: 44, fontSize: 13 }}
              onClick={() => submitSale()}
            >
              {submitting ? "Processing..." : "Complete Sale & Print Receipt"}
            </button>
          </div>
        </div>
      </aside>

      {/* Held Bills Queue Modal */}
      {heldModalOpen && (
        <div className="saas-modal-backdrop open" onClick={() => setHeldModalOpen(false)}>
          <div className="saas-modal" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-between items-center mb-3">
              <h3 className="panel-title m-0">Held Bills Queue</h3>
              <button type="button" className="saas-btn saas-btn-outline" style={{ height: 30 }} onClick={() => setHeldModalOpen(false)}>
                Close
              </button>
            </div>
            {heldCarts.length === 0 ? (
              <p className="text-xs py-4 text-center" style={{ color: "var(--muted)" }}>
                No paused bills right now. Use &ldquo;Hold Bill&rdquo; to pause a transaction.
              </p>
            ) : (
              <div className="space-y-2">
                {heldCarts.map((hc) => (
                  <div
                    key={hc.id}
                    className="p-3 rounded-xl border flex justify-between items-center gap-2 text-xs"
                    style={{ backgroundColor: "var(--surface-2)", borderColor: "var(--line)" }}
                  >
                    <div>
                      <div className="font-bold">{hc.patientName}</div>
                      <div style={{ color: "var(--muted)" }}>
                        {hc.items.length} item(s) · Paused at {hc.time}
                      </div>
                    </div>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        className="saas-btn saas-btn-tomato"
                        style={{ height: 30, padding: "0 10px" }}
                        onClick={() => {
                          setCart(hc.items);
                          setPatientName(hc.patientName === "Walk-in Patient" ? "" : hc.patientName);
                          setHeldCarts((prev) => prev.filter((x) => x.id !== hc.id));
                          setHeldModalOpen(false);
                          showToast("Resumed held bill.", "success");
                        }}
                      >
                        Resume
                      </button>
                      <button
                        type="button"
                        className="saas-btn saas-btn-outline"
                        style={{ height: 30, padding: "0 10px" }}
                        onClick={() => setHeldCarts((prev) => prev.filter((x) => x.id !== hc.id))}
                      >
                        Drop
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Owner Discount Authorization Modal */}
      {ownerModalOpen && (
        <div className="saas-modal-backdrop open">
          <div className="saas-modal">
            <h3 className="panel-title">Owner Authorization Required</h3>
            <p className="text-xs mb-3">
              Discount of {discountPercent}% exceeds the cashier limit. Enter the Pharmacy Owner password to authorize this discount.
            </p>
            <input
              type="password"
              className="mini-input mb-3"
              placeholder="Owner password (e.g. admin123)"
              value={ownerPassword}
              onChange={(e) => setOwnerPassword(e.target.value)}
            />
            <div className="flex gap-2">
              <button type="button" className="saas-btn saas-btn-outline flex-1" onClick={() => setOwnerModalOpen(false)}>
                Cancel
              </button>
              <button type="button" className="saas-btn saas-btn-tomato flex-1" onClick={() => submitSale(ownerPassword)}>
                Authorize &amp; Complete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 80mm Thermal Receipt Modal */}
      {receiptData && (
        <div className="saas-modal-backdrop open">
          <div className="saas-modal" style={{ maxWidth: 400 }}>
            <div className="flex justify-between items-center">
              <h3 className="panel-title m-0">80mm Thermal Receipt</h3>
              <button type="button" className="saas-btn saas-btn-outline" style={{ height: 30 }} onClick={() => setReceiptData(null)}>
                Close
              </button>
            </div>
            <div className="receipt-paper">
              <div style={{ textAlign: "center", fontWeight: "bold", fontSize: 15 }}>
                {pharmacy?.name || "SEHAT STOCK PHARMACY"}
              </div>
              <div style={{ textAlign: "center" }}>{pharmacy?.address}</div>
              <div style={{ textAlign: "center", marginBottom: 8 }}>
                {receiptData.invoice.invoiceNumber} | {new Date(receiptData.invoice.createdAt).toLocaleString("en-PK")}
              </div>
              <div>Patient: {receiptData.sale.customerName} ({receiptData.sale.customerPhone})</div>
              <div>Payment: {receiptData.sale.paymentMethod} | Rx: {receiptData.sale.rxVerified ? "Verified" : "OTC"}</div>
              <hr style={{ border: "none", borderTop: "1px dashed var(--ink)", margin: "8px 0" }} />
              {(receiptData.items || []).map((it: any) => (
                <div key={it._id} style={{ display: "flex", justifyContent: "space-between" }}>
                  <span>{it.medicineName} ({it.batchNumber}) ×{it.quantity}</span>
                  <span>PKR {it.totalPrice}</span>
                </div>
              ))}
              <hr style={{ border: "none", borderTop: "1px dashed var(--ink)", margin: "8px 0" }} />
              <div style={{ display: "flex", justifyContent: "space-between" }}><span>Subtotal</span><span>PKR {receiptData.sale.subtotal}</span></div>
              <div style={{ display: "flex", justifyContent: "space-between" }}><span>Discount</span><span>- PKR {receiptData.sale.discountAmount}</span></div>
              <div style={{ display: "flex", justifyContent: "space-between", fontWeight: "bold", fontSize: 14, marginTop: 4 }}>
                <span>TOTAL PAID</span><span>PKR {receiptData.sale.totalAmount}</span>
              </div>
              <div style={{ textAlign: "center", marginTop: 10, fontSize: 11 }}>
                {tenant?.settings?.receiptDisclaimer || "Thank you for choosing Sehat Stock."}
              </div>
            </div>
            <div className="flex gap-2">
              <button type="button" className="saas-btn saas-btn-tomato flex-1" onClick={() => window.print()}>
                Print 80mm Receipt
              </button>
              <button type="button" className="saas-btn saas-btn-ink flex-1" onClick={() => setReceiptData(null)}>
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

import React, { useEffect, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { apiRequest } from "../../services/api";
import { useToast } from "../../components/ToastProvider";

export const SalesInvoicesPage: React.FC = () => {
  const [sales, setSales] = useState<any[]>([]);
  const [selected, setSelected] = useState<any>(null);

  useEffect(() => {
    apiRequest<{ data: any[] }>("/pos/sales")
      .then((res) => setSales(res.data || []))
      .catch(() => {});
  }, []);

  return (
    <div className="space-y-4">
      <div className="admin-header-row">
        <h1 className="admin-title">Sales &amp; Invoices Ledger</h1>
      </div>
      <div className="panel-card">
        <table className="data-table">
          <thead>
            <tr><th>Invoice #</th><th>Date</th><th>Patient</th><th>Payment</th><th>Status</th><th>Total</th><th>Action</th></tr>
          </thead>
          <tbody>
            {sales.map((s) => (
              <tr key={s._id}>
                <td><strong>{s.invoiceNo}</strong></td>
                <td>{new Date(s.createdAt).toLocaleString("en-PK")}</td>
                <td>{s.customerName}</td>
                <td><span className="badge badge-sky">{s.paymentMethod}</span></td>
                <td><span className={`badge ${s.status === "COMPLETED" ? "badge-sage" : "badge-butter"}`}>{s.status}</span></td>
                <td><strong>PKR {s.totalAmount}</strong></td>
                <td>
                  <button type="button" className="saas-btn saas-btn-outline" style={{ height: 28, padding: "0 10px" }} onClick={() => setSelected(s)}>
                    Receipt
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {selected && (
        <div className="saas-modal-backdrop open">
          <div className="saas-modal" style={{ maxWidth: 400 }}>
            <div className="flex justify-between items-center">
              <h3 className="panel-title m-0">Invoice {selected.invoiceNo}</h3>
              <button type="button" className="saas-btn saas-btn-outline" onClick={() => setSelected(null)}>Close</button>
            </div>
            <div className="receipt-paper">
              <div style={{ textAlign: "center", fontWeight: "bold" }}>SEHAT STOCK PHARMACY</div>
              <div style={{ textAlign: "center", marginBottom: 8 }}>{selected.invoiceNo}</div>
              <div>Patient: {selected.customerName} ({selected.customerPhone})</div>
              <hr style={{ border: "none", borderTop: "1px dashed var(--ink)", margin: "8px 0" }} />
              {(selected.items || []).map((it: any) => (
                <div key={it._id} style={{ display: "flex", justifyContent: "space-between" }}>
                  <span>{it.medicineName} ({it.batchNumber}) ×{it.quantity}</span>
                  <span>PKR {it.totalPrice}</span>
                </div>
              ))}
              <hr style={{ border: "none", borderTop: "1px dashed var(--ink)", margin: "8px 0" }} />
              <div style={{ display: "flex", justifyContent: "space-between", fontWeight: "bold" }}>
                <span>TOTAL</span><span>PKR {selected.totalAmount}</span>
              </div>
            </div>
            <button type="button" className="saas-btn saas-btn-tomato w-full" onClick={() => window.print()}>
              Print Receipt
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export const ReturnsPage: React.FC = () => {
  const { showToast } = useToast();
  const [invoiceQuery, setInvoiceQuery] = useState("INV-2026-080");
  const [lookup, setLookup] = useState<any>(null);
  const [qtys, setQtys] = useState<Record<string, number>>({});
  const [reason, setReason] = useState("Doctor changed prescription / Unopened seal intact");
  const [refundMethod, setRefundMethod] = useState<"CASH" | "STORE_CREDIT">("CASH");
  const [history, setHistory] = useState<any[]>([]);

  const loadHistory = () => {
    apiRequest<{ data: any[] }>("/returns")
      .then((res) => setHistory(res.data || []))
      .catch(() => {});
  };

  useEffect(() => {
    loadHistory();
  }, []);

  const handleLookup = async () => {
    try {
      const res = await apiRequest<{ data: any }>(`/returns/lookup/${encodeURIComponent(invoiceQuery)}`);
      setLookup(res.data);
      const init: Record<string, number> = {};
      (res.data.items || []).forEach((it: any) => {
        if (it.returnableQuantity > 0) init[it._id] = 1;
      });
      setQtys(init);
    } catch (err: any) {
      setLookup(null);
      showToast(err.message, "error");
    }
  };

  const processReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    const items = Object.entries(qtys)
      .filter(([, q]) => q > 0)
      .map(([saleItemId, quantity]) => ({ saleItemId, quantity }));
    if (!items.length) return showToast("Select at least one return quantity.", "error");
    try {
      const res = await apiRequest<{ data: { returnNumber: string; refundAmount: number } }>("/returns", {
        method: "POST",
        body: JSON.stringify({ invoiceNumber: lookup.invoice.invoiceNumber, reason, refundMethod, items }),
      });
      showToast(`Return ${res.data.returnNumber} processed (PKR ${res.data.refundAmount})`, "success");
      setLookup(null);
      loadHistory();
    } catch (err: any) {
      showToast(err.message, "error");
    }
  };

  return (
    <div className="space-y-5">
      <div className="admin-header-row">
        <h1 className="admin-title">Traceable Customer Returns</h1>
        <div className="flex gap-2">
          <input className="mini-input" value={invoiceQuery} onChange={(e) => setInvoiceQuery(e.target.value)} placeholder="INV-2026-080" />
          <button type="button" className="saas-btn saas-btn-tomato" onClick={handleLookup}>
            Lookup Invoice
          </button>
        </div>
      </div>

      {lookup && (
        <form onSubmit={processReturn} className="panel-card space-y-4">
          <div className="flex justify-between items-center">
            <div>
              <strong>{lookup.invoice.invoiceNumber}</strong> · Patient: {lookup.invoice.customerName}
            </div>
            <span className="badge badge-butter">{lookup.sale.status}</span>
          </div>
          <table className="data-table">
            <thead>
              <tr><th>Medicine</th><th>Batch</th><th>Sold / Returnable</th><th>Return Qty</th></tr>
            </thead>
            <tbody>
              {(lookup.items || []).map((it: any) => (
                <tr key={it._id}>
                  <td><strong>{it.medicineName}</strong></td>
                  <td>{it.batchNumber}</td>
                  <td>{it.quantity} / <strong>{it.returnableQuantity}</strong></td>
                  <td>
                    <input
                      type="number"
                      className="mini-input w-24"
                      min={0}
                      max={it.returnableQuantity}
                      value={qtys[it._id] || 0}
                      onChange={(e) => setQtys({ ...qtys, [it._id]: Number(e.target.value) })}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="grid sm:grid-cols-2 gap-3">
            <input className="mini-input" required value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Return reason" />
            <select className="mini-input" value={refundMethod} onChange={(e) => setRefundMethod(e.target.value as any)}>
              <option value="CASH">Cash Refund</option>
              <option value="STORE_CREDIT">Store Credit</option>
            </select>
          </div>
          <button type="submit" className="saas-btn saas-btn-tomato">Process Return &amp; Restore Batch Stock</button>
        </form>
      )}

      <div className="panel-card">
        <h2 className="panel-title">Return Vouchers History</h2>
        <table className="data-table">
          <thead><tr><th>Return #</th><th>Invoice</th><th>Reason</th><th>Method</th><th>Refund</th></tr></thead>
          <tbody>
            {history.map((r) => (
              <tr key={r._id}>
                <td><strong>{r.returnNumber}</strong></td>
                <td>{r.invoiceNumber}</td>
                <td>{r.reason}</td>
                <td><span className="badge badge-sky">{r.refundMethod}</span></td>
                <td><strong>PKR {r.refundAmount}</strong></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export const PurchasesPage: React.FC = () => {
  const { selectedBranchId } = useOutletContext<{ selectedBranchId: string }>();
  const { showToast } = useToast();
  const [pos, setPos] = useState<any[]>([]);
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [meds, setMeds] = useState<any[]>([]);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    supplierId: "",
    medicineId: "",
    batchNumber: "",
    expiryDate: "",
    quantity: 50,
    unitPrice: 100,
    taxAmount: 0,
    receiveImmediately: true,
  });

  const load = () => {
    Promise.all([
      apiRequest<{ data: any[] }>("/purchases"),
      apiRequest<{ data: any[] }>("/suppliers"),
      apiRequest<{ data: any[] }>("/medicines"),
    ])
      .then(([p, s, m]) => {
        setPos(p.data || []);
        setSuppliers(s.data || []);
        setMeds(m.data || []);
        if (!form.supplierId && s.data?.length) setForm((f) => ({ ...f, supplierId: s.data[0]._id }));
        if (!form.medicineId && m.data?.length) setForm((f) => ({ ...f, medicineId: m.data[0]._id }));
      })
      .catch(() => {});
  };

  useEffect(() => {
    load();
  }, []);

  const createPo = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest("/purchases", {
        method: "POST",
        body: JSON.stringify({
          supplierId: form.supplierId,
          branchId: selectedBranchId || undefined,
          taxAmount: Number(form.taxAmount),
          receiveImmediately: form.receiveImmediately,
          items: [
            {
              medicineId: form.medicineId,
              batchNumber: form.batchNumber,
              expiryDate: form.expiryDate,
              quantity: Number(form.quantity),
              unitPrice: Number(form.unitPrice),
            },
          ],
        }),
      });
      setOpen(false);
      showToast("Purchase order recorded!", "success");
      load();
    } catch (err: any) {
      showToast(err.message, "error");
    }
  };

  const receivePo = async (id: string) => {
    try {
      await apiRequest(`/purchases/${id}/receive`, { method: "POST" });
      showToast("PO stock received into batches!", "success");
      load();
    } catch (err: any) {
      showToast(err.message, "error");
    }
  };

  return (
    <div className="space-y-4">
      <div className="admin-header-row">
        <h1 className="admin-title">Purchases &amp; Stock Receiving</h1>
        <button type="button" className="saas-btn saas-btn-tomato" onClick={() => setOpen(true)}>
          + New Purchase Order
        </button>
      </div>

      <div className="panel-card">
        <table className="data-table">
          <thead><tr><th>PO Ref</th><th>Supplier</th><th>Status</th><th>Total (PKR)</th><th>Action</th></tr></thead>
          <tbody>
            {pos.map((p) => (
              <tr key={p._id}>
                <td><strong>{p.referenceNo}</strong></td>
                <td>{p.supplierId?.companyName || "—"}</td>
                <td><span className={`badge ${p.status === "RECEIVED" ? "badge-sage" : "badge-butter"}`}>{p.status}</span></td>
                <td><strong>PKR {p.totalAmount}</strong></td>
                <td>
                  {p.status === "PENDING" ? (
                    <button type="button" className="saas-btn saas-btn-tomato" style={{ height: 28 }} onClick={() => receivePo(p._id)}>
                      Receive Stock
                    </button>
                  ) : (
                    <span className="text-xs font-bold text-[#2f855a]">Received</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {open && (
        <div className="saas-modal-backdrop open">
          <div className="saas-modal">
            <div className="flex justify-between items-center mb-3">
              <h3 className="panel-title m-0">Create Purchase Order</h3>
              <button type="button" className="saas-btn saas-btn-outline" onClick={() => setOpen(false)}>Close</button>
            </div>
            <form onSubmit={createPo} className="form-grid">
              <div className="form-field full">
                <label>Supplier</label>
                <select className="mini-input" value={form.supplierId} onChange={(e) => setForm({ ...form, supplierId: e.target.value })}>
                  {suppliers.map((s) => <option key={s._id} value={s._id}>{s.companyName}</option>)}
                </select>
              </div>
              <div className="form-field full">
                <label>Medicine</label>
                <select className="mini-input" value={form.medicineId} onChange={(e) => setForm({ ...form, medicineId: e.target.value })}>
                  {meds.map((m) => <option key={m._id} value={m._id}>{m.brandName}</option>)}
                </select>
              </div>
              <div className="form-field"><label>Batch #</label><input className="mini-input" required value={form.batchNumber} onChange={(e) => setForm({ ...form, batchNumber: e.target.value })} /></div>
              <div className="form-field"><label>Expiry</label><input type="date" className="mini-input" required value={form.expiryDate} onChange={(e) => setForm({ ...form, expiryDate: e.target.value })} /></div>
              <div className="form-field"><label>Qty</label><input type="number" className="mini-input" required min={1} value={form.quantity} onChange={(e) => setForm({ ...form, quantity: Number(e.target.value) })} /></div>
              <div className="form-field"><label>Unit Buy Price</label><input type="number" className="mini-input" required min={0} value={form.unitPrice} onChange={(e) => setForm({ ...form, unitPrice: Number(e.target.value) })} /></div>
              <label className="form-field full flex-row items-center gap-2">
                <input type="checkbox" checked={form.receiveImmediately} onChange={(e) => setForm({ ...form, receiveImmediately: e.target.checked })} />
                <span>Receive immediately into FEFO inventory</span>
              </label>
              <button type="submit" className="saas-btn saas-btn-tomato col-span-2 h-10">Create Purchase Order</button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export const SuppliersPage: React.FC = () => {
  const { showToast } = useToast();
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [open, setOpen] = useState(false);
  const [paySup, setPaySup] = useState<any>(null);
  const [payForm, setPayForm] = useState({ amount: 5000, method: "BANK_TRANSFER", reference: "" });
  const [form, setForm] = useState({ companyName: "", contactPerson: "", phone: "", email: "", city: "Karachi", ntn: "" });

  const load = () => {
    apiRequest<{ data: any[] }>("/suppliers")
      .then((res) => setSuppliers(res.data || []))
      .catch(() => {});
  };

  useEffect(() => {
    load();
  }, []);

  const addSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest("/suppliers", { method: "POST", body: JSON.stringify(form) });
      setOpen(false);
      showToast("Supplier registered!", "success");
      load();
    } catch (err: any) {
      showToast(err.message, "error");
    }
  };

  const recordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest(`/suppliers/${paySup._id}/payments`, { method: "POST", body: JSON.stringify(payForm) });
      setPaySup(null);
      showToast("Supplier payment recorded!", "success");
      load();
    } catch (err: any) {
      showToast(err.message, "error");
    }
  };

  return (
    <div className="space-y-4">
      <div className="admin-header-row">
        <h1 className="admin-title">Pharmaceutical Suppliers</h1>
        <button type="button" className="saas-btn saas-btn-tomato" onClick={() => setOpen(true)}>+ Add Supplier</button>
      </div>

      <div className="card-grid-2">
        {suppliers.map((s) => (
          <div key={s._id} className="panel-card space-y-2">
            <div className="flex justify-between items-center">
              <strong>{s.companyName}</strong>
              <span className="badge badge-sky">{s.city}</span>
            </div>
            <div className="text-xs opacity-75">Contact: {s.contactPerson} · {s.phone} · NTN: {s.ntn || "N/A"}</div>
            <div className="flex justify-between items-center pt-2 border-t border-[var(--ink)]/10">
              <div className="text-xs">
                Outstanding: <strong className="text-[var(--margin)]">PKR {Number(s.outstandingBalance || 0).toLocaleString()}</strong>
              </div>
              <button type="button" className="saas-btn saas-btn-sage" style={{ height: 28 }} onClick={() => setPaySup(s)}>
                Record Payment
              </button>
            </div>
          </div>
        ))}
      </div>

      {open && (
        <div className="saas-modal-backdrop open">
          <div className="saas-modal">
            <div className="flex justify-between items-center mb-3">
              <h3 className="panel-title m-0">Register Supplier</h3>
              <button type="button" className="saas-btn saas-btn-outline" onClick={() => setOpen(false)}>Close</button>
            </div>
            <form onSubmit={addSupplier} className="space-y-3">
              <input className="mini-input" required placeholder="Company Name" value={form.companyName} onChange={(e) => setForm({ ...form, companyName: e.target.value })} />
              <input className="mini-input" placeholder="Contact Person" value={form.contactPerson} onChange={(e) => setForm({ ...form, contactPerson: e.target.value })} />
              <input className="mini-input" placeholder="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              <input className="mini-input" placeholder="NTN" value={form.ntn} onChange={(e) => setForm({ ...form, ntn: e.target.value })} />
              <button type="submit" className="saas-btn saas-btn-tomato w-full h-10">Save Supplier</button>
            </form>
          </div>
        </div>
      )}

      {paySup && (
        <div className="saas-modal-backdrop open">
          <div className="saas-modal">
            <div className="flex justify-between items-center mb-3">
              <h3 className="panel-title m-0">Pay {paySup.companyName}</h3>
              <button type="button" className="saas-btn saas-btn-outline" onClick={() => setPaySup(null)}>Close</button>
            </div>
            <form onSubmit={recordPayment} className="space-y-3">
              <input type="number" className="mini-input" required min={1} value={payForm.amount} onChange={(e) => setPayForm({ ...payForm, amount: Number(e.target.value) })} />
              <input className="mini-input" required placeholder="Bank / Cheque Ref" value={payForm.reference} onChange={(e) => setPayForm({ ...payForm, reference: e.target.value })} />
              <button type="submit" className="saas-btn saas-btn-tomato w-full h-10">Confirm Payment</button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

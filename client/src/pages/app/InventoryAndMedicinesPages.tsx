import React, { useEffect, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { apiRequest } from "../../services/api";
import { useToast } from "../../components/ToastProvider";

export const MedicinesPage: React.FC = () => {
  const { selectedBranchId } = useOutletContext<{ selectedBranchId: string }>();
  const { showToast } = useToast();
  const [meds, setMeds] = useState<any[]>([]);
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    brandName: "",
    genericName: "",
    category: "Pain Relief",
    strength: "500mg",
    dosageForm: "Tablet",
    manufacturer: "GSK Pakistan",
    barcode: "",
    basePurchasePrice: 100,
    baseSellingPrice: 135,
    reorderLevel: 25,
    requiresPrescription: false,
    batchNumber: "",
    expiryDate: "",
    quantity: 50,
  });

  const load = () => {
    const qs = search ? `?search=${encodeURIComponent(search)}` : "";
    apiRequest<{ data: any[] }>(`/medicines${qs}`)
      .then((res) => setMeds(res.data || []))
      .catch(() => {});
  };

  useEffect(() => {
    load();
  }, [search]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest("/medicines", {
        method: "POST",
        body: JSON.stringify({
          brandName: form.brandName,
          genericName: form.genericName,
          category: form.category,
          strength: form.strength,
          dosageForm: form.dosageForm,
          manufacturer: form.manufacturer,
          barcode: form.barcode || undefined,
          basePurchasePrice: Number(form.basePurchasePrice),
          baseSellingPrice: Number(form.baseSellingPrice),
          reorderLevel: Number(form.reorderLevel),
          requiresPrescription: form.requiresPrescription,
          initialBatch: form.batchNumber
            ? {
                branchId: selectedBranchId || undefined,
                batchNumber: form.batchNumber,
                expiryDate: form.expiryDate,
                quantity: Number(form.quantity),
              }
            : undefined,
        }),
      });
      setModalOpen(false);
      showToast("Medicine registered in formulary!", "success");
      load();
    } catch (err: any) {
      showToast(err.message, "error");
    }
  };

  return (
    <div className="space-y-4">
      <div className="admin-header-row">
        <h1 className="admin-title">Medicine Formulary</h1>
        <div className="flex gap-2">
          <input className="mini-input" placeholder="Search brand / salt / SKU..." value={search} onChange={(e) => setSearch(e.target.value)} />
          <button type="button" className="saas-btn saas-btn-tomato" onClick={() => setModalOpen(true)}>
            + Add Medicine
          </button>
        </div>
      </div>

      <div className="panel-card">
        <table className="data-table">
          <thead>
            <tr>
              <th>SKU / Brand</th>
              <th>Generic Salt</th>
              <th>Category</th>
              <th>Rx</th>
              <th>Sell Price</th>
              <th>Valid Stock</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {meds.map((m) => (
              <tr key={m._id}>
                <td>
                  <strong>{m.brandName}</strong>
                  <div className="text-[11px] opacity-60">{m.sku} · {m.strength} {m.dosageForm}</div>
                </td>
                <td>{m.genericName}</td>
                <td><span className="badge badge-sky">{m.category}</span></td>
                <td><span className={`badge ${m.requiresPrescription ? "badge-tomato" : "badge-sage"}`}>{m.requiresPrescription ? "Rx" : "OTC"}</span></td>
                <td>PKR {m.baseSellingPrice}</td>
                <td><strong>{m.totalStock}</strong></td>
                <td><span className={`badge ${m.isLowStock ? "badge-tomato" : "badge-sage"}`}>{m.isLowStock ? "Low Stock" : "Healthy"}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {modalOpen && (
        <div className="saas-modal-backdrop open">
          <div className="saas-modal">
            <div className="flex justify-between items-center mb-3">
              <h3 className="panel-title m-0">Register Medicine &amp; Optional Batch</h3>
              <button type="button" className="saas-btn saas-btn-outline" onClick={() => setModalOpen(false)}>Close</button>
            </div>
            <form onSubmit={handleCreate} className="form-grid">
              <div className="form-field full"><label>Brand Name</label><input className="mini-input" required value={form.brandName} onChange={(e) => setForm({ ...form, brandName: e.target.value })} /></div>
              <div className="form-field full"><label>Generic Salt</label><input className="mini-input" required value={form.genericName} onChange={(e) => setForm({ ...form, genericName: e.target.value })} /></div>
              <div className="form-field"><label>Category</label><input className="mini-input" required value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} /></div>
              <div className="form-field"><label>Strength</label><input className="mini-input" required value={form.strength} onChange={(e) => setForm({ ...form, strength: e.target.value })} /></div>
              <div className="form-field"><label>Buy Price (PKR)</label><input type="number" className="mini-input" required value={form.basePurchasePrice} onChange={(e) => setForm({ ...form, basePurchasePrice: Number(e.target.value) })} /></div>
              <div className="form-field"><label>Sell Price (PKR)</label><input type="number" className="mini-input" required value={form.baseSellingPrice} onChange={(e) => setForm({ ...form, baseSellingPrice: Number(e.target.value) })} /></div>
              <div className="form-field"><label>Initial Batch #</label><input className="mini-input" value={form.batchNumber} onChange={(e) => setForm({ ...form, batchNumber: e.target.value })} placeholder="Optional" /></div>
              <div className="form-field"><label>Expiry Date</label><input type="date" className="mini-input" value={form.expiryDate} onChange={(e) => setForm({ ...form, expiryDate: e.target.value })} /></div>
              <label className="form-field full flex-row items-center gap-2">
                <input type="checkbox" checked={form.requiresPrescription} onChange={(e) => setForm({ ...form, requiresPrescription: e.target.checked })} />
                <span>Requires Prescription (Rx-Only)</span>
              </label>
              <button type="submit" className="saas-btn saas-btn-tomato col-span-2 h-10">Save Medicine</button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export const InventoryPage: React.FC = () => {
  const { selectedBranchId } = useOutletContext<{ selectedBranchId: string }>();
  const { showToast } = useToast();
  const [batches, setBatches] = useState<any[]>([]);
  const [meds, setMeds] = useState<any[]>([]);
  const [filter, setFilter] = useState<"ALL" | "NEAR_EXPIRY" | "EXPIRED" | "LOW">("ALL");
  const [addOpen, setAddOpen] = useState(false);
  const [adjBatch, setAdjBatch] = useState<any>(null);
  const [adjForm, setAdjForm] = useState({ adjustmentQty: 10, movementType: "ADJUSTMENT", notes: "" });
  const [batchForm, setBatchForm] = useState({
    medicineId: "",
    batchNumber: "",
    expiryDate: "",
    purchasePrice: 100,
    sellingPrice: 130,
    quantity: 50,
  });

  const load = () => {
    Promise.all([
      apiRequest<{ data: any[] }>("/inventory/batches"),
      apiRequest<{ data: any[] }>("/medicines"),
    ])
      .then(([b, m]) => {
        setBatches(b.data || []);
        setMeds(m.data || []);
        if (!batchForm.medicineId && m.data?.length) {
          setBatchForm((f) => ({ ...f, medicineId: m.data[0]._id }));
        }
      })
      .catch(() => {});
  };

  useEffect(() => {
    load();
  }, []);

  const visibleBatches = batches.filter((b) => {
    if (filter === "NEAR_EXPIRY") return b.expiryStatus === "NEAR_EXPIRY";
    if (filter === "EXPIRED") return b.expiryStatus === "EXPIRED";
    if (filter === "LOW") return b.quantity <= 20;
    return true;
  });

  const handleAddBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest("/inventory/batches", {
        method: "POST",
        body: JSON.stringify({ ...batchForm, branchId: selectedBranchId || undefined }),
      });
      setAddOpen(false);
      showToast("Batch registered with FEFO tracking!", "success");
      load();
    } catch (err: any) {
      showToast(err.message, "error");
    }
  };

  const handleAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest("/inventory/adjust", {
        method: "POST",
        body: JSON.stringify({ batchId: adjBatch._id, ...adjForm }),
      });
      setAdjBatch(null);
      showToast("Stock adjusted and audited!", "success");
      load();
    } catch (err: any) {
      showToast(err.message, "error");
    }
  };

  return (
    <div className="space-y-4">
      <div className="admin-header-row">
        <h1 className="admin-title">FEFO Batch Inventory &amp; Expiry</h1>
        <div className="flex gap-2 flex-wrap">
          {(["ALL", "NEAR_EXPIRY", "EXPIRED", "LOW"] as const).map((f) => (
            <button key={f} type="button" className={`cat-pill ${filter === f ? "active" : ""}`} onClick={() => setFilter(f)}>
              {f.replace("_", " ")}
            </button>
          ))}
          <button type="button" className="saas-btn saas-btn-tomato" onClick={() => setAddOpen(true)}>
            + Register Batch
          </button>
        </div>
      </div>

      <div className="panel-card">
        <table className="data-table">
          <thead>
            <tr>
              <th>Medicine</th>
              <th>Batch #</th>
              <th>Branch</th>
              <th>Expiry (FEFO)</th>
              <th>Buy / Sell</th>
              <th>Qty</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {visibleBatches.map((b) => (
              <tr key={b._id}>
                <td>
                  <strong>{b.medicineId?.brandName}</strong>
                  <div className="text-[11px] opacity-60">{b.medicineId?.genericName}</div>
                </td>
                <td><strong>{b.batchNumber}</strong></td>
                <td>{b.branchId?.name || "Main"}</td>
                <td>
                  <span className={`badge ${b.expiryStatus === "EXPIRED" ? "badge-tomato" : b.expiryStatus === "NEAR_EXPIRY" ? "badge-butter" : "badge-sage"}`}>
                    {new Date(b.expiryDate).toLocaleDateString("en-PK")} ({b.daysToExpiry}d)
                  </span>
                </td>
                <td>PKR {b.purchasePrice} / {b.sellingPrice}</td>
                <td><strong>{b.quantity}</strong></td>
                <td>
                  <button
                    type="button"
                    className="saas-btn saas-btn-outline"
                    style={{ height: 28, padding: "0 10px" }}
                    onClick={() => setAdjBatch(b)}
                  >
                    Adjust
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {addOpen && (
        <div className="saas-modal-backdrop open">
          <div className="saas-modal">
            <div className="flex justify-between items-center mb-3">
              <h3 className="panel-title m-0">Register New Batch</h3>
              <button type="button" className="saas-btn saas-btn-outline" onClick={() => setAddOpen(false)}>Close</button>
            </div>
            <form onSubmit={handleAddBatch} className="form-grid">
              <div className="form-field full">
                <label>Medicine</label>
                <select className="mini-input" value={batchForm.medicineId} onChange={(e) => setBatchForm({ ...batchForm, medicineId: e.target.value })}>
                  {meds.map((m) => (
                    <option key={m._id} value={m._id}>{m.brandName} ({m.strength})</option>
                  ))}
                </select>
              </div>
              <div className="form-field"><label>Batch Number</label><input className="mini-input" required value={batchForm.batchNumber} onChange={(e) => setBatchForm({ ...batchForm, batchNumber: e.target.value })} /></div>
              <div className="form-field"><label>Expiry Date</label><input type="date" className="mini-input" required value={batchForm.expiryDate} onChange={(e) => setBatchForm({ ...batchForm, expiryDate: e.target.value })} /></div>
              <div className="form-field"><label>Quantity</label><input type="number" className="mini-input" required min={1} value={batchForm.quantity} onChange={(e) => setBatchForm({ ...batchForm, quantity: Number(e.target.value) })} /></div>
              <div className="form-field"><label>Purchase Price</label><input type="number" className="mini-input" required min={0} value={batchForm.purchasePrice} onChange={(e) => setBatchForm({ ...batchForm, purchasePrice: Number(e.target.value) })} /></div>
              <div className="form-field full"><label>Selling Price</label><input type="number" className="mini-input" required min={0} value={batchForm.sellingPrice} onChange={(e) => setBatchForm({ ...batchForm, sellingPrice: Number(e.target.value) })} /></div>
              <button type="submit" className="saas-btn saas-btn-tomato col-span-2 h-10">Save Batch</button>
            </form>
          </div>
        </div>
      )}

      {adjBatch && (
        <div className="saas-modal-backdrop open">
          <div className="saas-modal">
            <div className="flex justify-between items-center mb-3">
              <h3 className="panel-title m-0">Adjust Stock · {adjBatch.batchNumber}</h3>
              <button type="button" className="saas-btn saas-btn-outline" onClick={() => setAdjBatch(null)}>Close</button>
            </div>
            <form onSubmit={handleAdjust} className="space-y-3">
              <div className="form-field">
                <label>Movement Type</label>
                <select className="mini-input" value={adjForm.movementType} onChange={(e) => setAdjForm({ ...adjForm, movementType: e.target.value })}>
                  <option value="ADJUSTMENT">Manual Stock Adjustment</option>
                  <option value="DAMAGE">Damaged / Broken</option>
                  <option value="EXPIRED">Write-off Expired</option>
                </select>
              </div>
              <div className="form-field">
                <label>Quantity Delta (+ to add, - to deduct)</label>
                <input type="number" className="mini-input" required value={adjForm.adjustmentQty} onChange={(e) => setAdjForm({ ...adjForm, adjustmentQty: Number(e.target.value) })} />
              </div>
              <div className="form-field">
                <label>Audit Reason</label>
                <input className="mini-input" required minLength={3} value={adjForm.notes} onChange={(e) => setAdjForm({ ...adjForm, notes: e.target.value })} placeholder="Physical count variance / damage" />
              </div>
              <button type="submit" className="saas-btn saas-btn-tomato w-full h-10">Apply Adjustment</button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

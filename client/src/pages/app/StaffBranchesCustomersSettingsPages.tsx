import React, { useEffect, useState } from "react";
import { apiRequest } from "../../services/api";
import { useToast } from "../../components/ToastProvider";

export const StaffBranchesPage: React.FC = () => {
  const { showToast } = useToast();
  const [staff, setStaff] = useState<any[]>([]);
  const [branches, setBranches] = useState<any[]>([]);
  const [newStaff, setNewStaff] = useState({ name: "", email: "", phone: "+92 300 ", password: "", role: "CASHIER", branchId: "" });
  const [newBranch, setNewBranch] = useState({ name: "", code: "", address: "", city: "Lahore", phone: "+92 300 " });

  const load = () => {
    Promise.all([
      apiRequest<{ data: any[] }>("/pharmacy/staff"),
      apiRequest<{ data: any[] }>("/pharmacy/branches"),
    ])
      .then(([s, b]) => {
        setStaff(s.data || []);
        setBranches(b.data || []);
        if (!newStaff.branchId && b.data?.length) setNewStaff((f) => ({ ...f, branchId: b.data[0]._id }));
      })
      .catch(() => {});
  };

  useEffect(() => {
    load();
  }, []);

  const addStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest("/pharmacy/staff", { method: "POST", body: JSON.stringify(newStaff) });
      setNewStaff({ ...newStaff, name: "", email: "", password: "" });
      showToast("Staff member added!", "success");
      load();
    } catch (err: any) {
      showToast(err.message, "error");
    }
  };

  const addBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest("/pharmacy/branches", { method: "POST", body: JSON.stringify(newBranch) });
      setNewBranch({ name: "", code: "", address: "", city: "Lahore", phone: "+92 300 " });
      showToast("Branch created!", "success");
      load();
    } catch (err: any) {
      showToast(err.message, "error");
    }
  };

  return (
    <div className="space-y-5">
      <h1 className="admin-title">Staff &amp; Branches Management</h1>

      <div className="grid lg:grid-cols-2 gap-4">
        <form onSubmit={addStaff} className="panel-card space-y-2.5">
          <h2 className="panel-title">Invite / Add Staff Member</h2>
          <input className="mini-input" required placeholder="Full Name" value={newStaff.name} onChange={(e) => setNewStaff({ ...newStaff, name: e.target.value })} />
          <input type="email" className="mini-input" required placeholder="Email" value={newStaff.email} onChange={(e) => setNewStaff({ ...newStaff, email: e.target.value })} />
          <input className="mini-input" required placeholder="Phone" value={newStaff.phone} onChange={(e) => setNewStaff({ ...newStaff, phone: e.target.value })} />
          <input type="password" className="mini-input" required minLength={6} placeholder="Initial Password" value={newStaff.password} onChange={(e) => setNewStaff({ ...newStaff, password: e.target.value })} />
          <div className="grid grid-cols-2 gap-2">
            <select className="mini-input" value={newStaff.role} onChange={(e) => setNewStaff({ ...newStaff, role: e.target.value })}>
              <option value="PHARMACIST">Pharmacist</option>
              <option value="CASHIER">Cashier</option>
              <option value="PHARMACY_MANAGER">Manager</option>
              <option value="INVENTORY_STAFF">Inventory Staff</option>
              <option value="PHARMACY_ADMIN">Pharmacy Admin</option>
            </select>
            <select className="mini-input" value={newStaff.branchId} onChange={(e) => setNewStaff({ ...newStaff, branchId: e.target.value })}>
              {branches.map((b) => <option key={b._id} value={b._id}>{b.name}</option>)}
            </select>
          </div>
          <button type="submit" className="saas-btn saas-btn-tomato w-full">Add Staff Member</button>
        </form>

        <form onSubmit={addBranch} className="panel-card space-y-2.5">
          <h2 className="panel-title">Add Pharmacy Branch</h2>
          <input className="mini-input" required placeholder="Branch Name (e.g. Johar Town)" value={newBranch.name} onChange={(e) => setNewBranch({ ...newBranch, name: e.target.value })} />
          <input className="mini-input" required placeholder="Branch Code (e.g. LHR-JT)" value={newBranch.code} onChange={(e) => setNewBranch({ ...newBranch, code: e.target.value })} />
          <input className="mini-input" required placeholder="Street Address" value={newBranch.address} onChange={(e) => setNewBranch({ ...newBranch, address: e.target.value })} />
          <input className="mini-input" required placeholder="Phone" value={newBranch.phone} onChange={(e) => setNewBranch({ ...newBranch, phone: e.target.value })} />
          <button type="submit" className="saas-btn saas-btn-ink w-full">Create Branch</button>
        </form>
      </div>

      <div className="panel-card">
        <h2 className="panel-title">Staff Directory</h2>
        <table className="data-table">
          <thead><tr><th>Name</th><th>Role</th><th>Branch</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>
            {staff.map((st) => (
              <tr key={st._id}>
                <td><strong>{st.name}</strong><div className="text-[11px] opacity-60">{st.email}</div></td>
                <td><span className="badge badge-sky">{st.role}</span></td>
                <td>{st.branchId?.name || "All"}</td>
                <td><span className={`badge ${st.status === "ACTIVE" ? "badge-sage" : "badge-pink"}`}>{st.status}</span></td>
                <td>
                  <button
                    type="button"
                    className="saas-btn saas-btn-outline"
                    style={{ height: 28 }}
                    onClick={async () => {
                      await apiRequest(`/pharmacy/staff/${st._id}/status`, {
                        method: "PATCH",
                        body: JSON.stringify({ status: st.status === "ACTIVE" ? "INACTIVE" : "ACTIVE" }),
                      });
                      load();
                    }}
                  >
                    Toggle
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export const CustomersDirectoryPage: React.FC = () => {
  const [customers, setCustomers] = useState<any[]>([]);
  useEffect(() => {
    apiRequest<{ data: any[] }>("/pharmacy/customers")
      .then((res) => setCustomers(res.data || []))
      .catch(() => {});
  }, []);

  return (
    <div className="space-y-4">
      <h1 className="admin-title">Registered Pharmacy Customers</h1>
      <div className="panel-card">
        <table className="data-table">
          <thead><tr><th>Name</th><th>Email</th><th>Phone</th><th>WhatsApp Opt-In</th><th>Joined</th></tr></thead>
          <tbody>
            {customers.map((c) => (
              <tr key={c._id}>
                <td><strong>{c.name}</strong></td>
                <td>{c.email}</td>
                <td>{c.phone}</td>
                <td><span className={`badge ${c.whatsappOptIn ? "badge-sage" : "badge-pink"}`}>{c.whatsappOptIn ? "Yes" : "No"}</span></td>
                <td>{new Date(c.createdAt).toLocaleDateString("en-PK")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export const SettingsPage: React.FC = () => {
  const { showToast } = useToast();
  const [settings, setSettings] = useState<any>({ staffMaxDiscountPercent: 3, receiptDisclaimer: "", fefoEnabled: true });
  const [pharmacy, setPharmacy] = useState<any>({ name: "", phone: "", address: "", drugLicenseNo: "", ntn: "" });

  useEffect(() => {
    apiRequest<{ data: { tenant: any; pharmacy: any } }>("/pharmacy/settings")
      .then((res) => {
        if (res.data.tenant?.settings) setSettings(res.data.tenant.settings);
        if (res.data.pharmacy) setPharmacy(res.data.pharmacy);
      })
      .catch(() => {});
  }, []);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest("/pharmacy/settings", {
        method: "PATCH",
        body: JSON.stringify({ settings, pharmacyUpdates: pharmacy }),
      });
      showToast("Pharmacy settings saved!", "success");
    } catch (err: any) {
      showToast(err.message, "error");
    }
  };

  return (
    <form onSubmit={save} className="space-y-4 max-w-2xl">
      <h1 className="admin-title">Pharmacy Settings &amp; Policies</h1>
      <div className="panel-card space-y-3">
        <div className="form-field"><label>Pharmacy Display Name</label><input className="mini-input" value={pharmacy.name || ""} onChange={(e) => setPharmacy({ ...pharmacy, name: e.target.value })} /></div>
        <div className="form-field"><label>Drug Sale License #</label><input className="mini-input" value={pharmacy.drugLicenseNo || ""} onChange={(e) => setPharmacy({ ...pharmacy, drugLicenseNo: e.target.value })} /></div>
        <div className="form-field"><label>Staff Max Discount % (Owner Approval Threshold)</label><input type="number" className="mini-input" min={0} max={50} value={settings.staffMaxDiscountPercent ?? 3} onChange={(e) => setSettings({ ...settings, staffMaxDiscountPercent: Number(e.target.value) })} /></div>
        <div className="form-field"><label>80mm Thermal Receipt Disclaimer</label><input className="mini-input" value={settings.receiptDisclaimer || ""} onChange={(e) => setSettings({ ...settings, receiptDisclaimer: e.target.value })} /></div>
        <button type="submit" className="saas-btn saas-btn-tomato">Save Configuration</button>
      </div>
    </form>
  );
};

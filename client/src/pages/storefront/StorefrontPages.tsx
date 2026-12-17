import React, { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { PublicLayout } from "../../components/PublicLayout";
import { ChatwootWidget } from "../../components/ChatwootWidget";
import { apiRequest } from "../../services/api";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../components/ToastProvider";
import { MapPin, Clock, Phone, ShoppingBag, Upload, AlertTriangle } from "lucide-react";

export const StoreDirectoryPage: React.FC = () => {
  const [stores, setStores] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest<{ data: any[] }>("/storefront/pharmacies")
      .then((res) => setStores(res.data || []))
      .finally(() => setLoading(false));
  }, []);

  return (
    <PublicLayout>
      <section className="max-w-6xl mx-auto px-4 py-12 space-y-6">
        <div>
          <span className="badge badge-sage">Licensed Pharmacy Storefronts</span>
          <h1 className="text-3xl font-extrabold uppercase mt-2">Choose Your Pharmacy</h1>
        </div>
        {loading ? (
          <div className="panel-card">Loading pharmacies...</div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {stores.map((s) => (
              <div key={s.slug} className="panel-card flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex justify-between items-start gap-2">
                    <h2 className="font-extrabold text-lg">{s.name}</h2>
                    <span className="badge badge-butter">{s.city}</span>
                  </div>
                  <p className="text-xs text-[var(--ink)]/70">{s.tagline}</p>
                  <div className="text-xs space-y-1 pt-2 text-[var(--ink)]/80">
                    <div className="flex items-center gap-1.5"><MapPin className="w-3.5 h-3.5" /> {s.address}</div>
                    <div className="flex items-center gap-1.5"><Clock className="w-3.5 h-3.5" /> {s.businessHours}</div>
                    <div className="flex items-center gap-1.5"><Phone className="w-3.5 h-3.5" /> {s.phone}</div>
                  </div>
                </div>
                <Link to={`/store/${s.slug}`} className="saas-btn saas-btn-tomato w-full">
                  Open Storefront →
                </Link>
              </div>
            ))}
          </div>
        )}
      </section>
    </PublicLayout>
  );
};

interface CartLine {
  medicineId: string;
  brandName: string;
  sellingPrice: number;
  quantity: number;
  requiresPrescription: boolean;
}

export const PharmacyStorefrontPage: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { showToast } = useToast();

  const [store, setStore] = useState<any>(null);
  const [branchId, setBranchId] = useState("");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("ALL");
  const cartKey = `sehatstock_store_cart_${slug || "default"}`;
  const [cart, setCart] = useState<CartLine[]>(() => {
    try {
      const saved = localStorage.getItem(cartKey);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [fulfillmentType, setFulfillmentType] = useState<"DELIVERY" | "PICKUP">("DELIVERY");
  const [paymentMethod, setPaymentMethod] = useState<"COD" | "PAY_AT_PHARMACY" | "MANUAL_TRANSFER">("COD");
  const [address, setAddress] = useState({ recipientName: "", phone: "", street: "", city: "Lahore" });
  const [rxFile, setRxFile] = useState<File | null>(null);
  const [prescriptionId, setPrescriptionId] = useState<string>("");
  const [uploadingRx, setUploadingRx] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(cartKey, JSON.stringify(cart));
    } catch {}
  }, [cart, cartKey]);

  useEffect(() => {
    if (user?.actorType === "CUSTOMER") {
      apiRequest<{ data: any }>("/customer/profile")
        .then((res) => {
          const defAddr =
            (res.data?.customer?.addresses || []).find((a: any) => a.isDefault) ||
            res.data?.customer?.addresses?.[0];
          if (defAddr) {
            setAddress({
              recipientName: defAddr.recipientName || res.data.customer.name || "",
              phone: defAddr.phone || res.data.customer.phone || "",
              street: defAddr.street || "",
              city: defAddr.city || "Lahore",
            });
          } else if (res.data?.customer) {
            setAddress((a) => ({
              ...a,
              recipientName: a.recipientName || res.data.customer.name || "",
              phone: a.phone || res.data.customer.phone || "",
            }));
          }
        })
        .catch(() => {});
    }
  }, [user]);

  const loadStore = (bId = branchId, q = search, cat = category) => {
    const qs = new URLSearchParams();
    if (bId) qs.set("branchId", bId);
    if (q) qs.set("search", q);
    if (cat !== "ALL") qs.set("category", cat);
    apiRequest<{ data: any }>(`/storefront/${slug}?${qs.toString()}`)
      .then((res) => {
        setStore(res.data);
        if (!branchId && res.data.selectedBranchId) setBranchId(res.data.selectedBranchId);
      })
      .catch((err) => showToast(err.message, "error"));
  };

  useEffect(() => {
    loadStore("", "", "ALL");
  }, [slug]);

  const addToCart = (med: any) => {
    if (!med.inStock) {
      showToast("This medicine is currently out of stock at the selected branch.", "error");
      return;
    }
    const existing = cart.find((i) => i.medicineId === med._id);
    if (existing && typeof med.totalStock === "number" && existing.quantity >= med.totalStock) {
      showToast(`Only ${med.totalStock} unit(s) available at the selected branch.`, "error");
      return;
    }
    setCart((prev) => {
      const match = prev.find((i) => i.medicineId === med._id);
      if (match) {
        return prev.map((i) => (i.medicineId === med._id ? { ...i, quantity: i.quantity + 1 } : i));
      }
      return [
        ...prev,
        {
          medicineId: med._id,
          brandName: med.brandName,
          sellingPrice: med.sellingPrice,
          quantity: 1,
          requiresPrescription: med.requiresPrescription,
        },
      ];
    });
    showToast(`Added ${med.brandName} to cart`);
  };

  const needsRx = cart.some((c) => c.requiresPrescription);
  const subtotal = cart.reduce((s, c) => s + c.sellingPrice * c.quantity, 0);
  const deliveryFee =
    cart.length > 0 && fulfillmentType === "DELIVERY" && store?.pharmacy
      ? subtotal >= store.pharmacy.freeDeliveryThreshold
        ? 0
        : store.pharmacy.deliveryFee
      : 0;

  const handleUploadRx = async () => {
    if (!rxFile) return;
    if (!user || user.actorType !== "CUSTOMER") {
      showToast("Please sign in as a customer to upload prescriptions.", "error");
      navigate(`/customer/login?redirect=${encodeURIComponent(`/store/${slug}`)}`);
      return;
    }
    setUploadingRx(true);
    try {
      const fd = new FormData();
      fd.append("file", rxFile);
      fd.append("branchId", branchId);
      const res = await apiRequest<{ data: { _id: string } }>("/customer/prescriptions", {
        method: "POST",
        body: fd,
        isFormData: true,
      });
      setPrescriptionId(res.data._id);
      showToast("Prescription uploaded securely! Queued for pharmacist verification.", "success");
    } catch (err: any) {
      showToast(err.message, "error");
    } finally {
      setUploadingRx(false);
    }
  };

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cart.length) return showToast("Your cart is empty.", "error");
    if (!user || user.actorType !== "CUSTOMER") {
      showToast("Please sign in as a customer to place an order.", "error");
      navigate(`/customer/login?redirect=${encodeURIComponent(`/store/${slug}`)}`);
      return;
    }
    if (needsRx && !prescriptionId) {
      return showToast("Upload a prescription first for Rx-only medicines.", "error");
    }
    if (fulfillmentType === "DELIVERY" && (!address.recipientName.trim() || !address.phone.trim() || !address.street.trim())) {
      return showToast("Enter recipient name, phone number, and street address for delivery.", "error");
    }

    setSubmitting(true);
    try {
      const res = await apiRequest<{ data: { order: { orderNumber: string } } }>("/customer/orders", {
        method: "POST",
        body: JSON.stringify({
          branchId,
          items: cart.map((c) => ({ medicineId: c.medicineId, quantity: c.quantity })),
          fulfillmentType,
          deliveryAddress: fulfillmentType === "DELIVERY" ? address : undefined,
          paymentMethod,
          prescriptionId: prescriptionId || undefined,
        }),
      });
      setCart([]);
      setPrescriptionId("");
      showToast(`Order ${res.data.order.orderNumber} placed!`, "success");
      navigate("/portal");
    } catch (err: any) {
      showToast(err.message, "error");
    } finally {
      setSubmitting(false);
    }
  };

  if (!store) {
    return (
      <PublicLayout>
        <div className="max-w-6xl mx-auto p-8">Loading pharmacy storefront...</div>
      </PublicLayout>
    );
  }

  return (
    <PublicLayout>
      <ChatwootWidget pharmacySlug={slug} />
      <div className="bg-[var(--ink)] text-[var(--surface-2)] py-8 px-4">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between gap-4 items-start md:items-center">
          <div className="space-y-1">
            <span className="badge badge-tomato">Verified Pharmacy Storefront</span>
            <h1 className="text-3xl font-extrabold uppercase">{store.pharmacy.name}</h1>
            <p className="text-xs text-[var(--surface-2)]/75">
              {store.pharmacy.address} · {store.pharmacy.phone} · {store.pharmacy.businessHours}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <select
              className="saas-select"
              value={branchId}
              onChange={(e) => {
                setBranchId(e.target.value);
                loadStore(e.target.value, search, category);
              }}
            >
              {(store.branches || []).map((b: any) => (
                <option key={b._id} value={b._id}>
                  Branch: {b.name}
                </option>
              ))}
            </select>
            <Link to="/portal" className="saas-btn saas-btn-sage">
              My Orders &amp; Support
            </Link>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 py-8 grid lg:grid-cols-3 gap-6">
        {/* Catalog */}
        <div className="lg:col-span-2 space-y-4">
          <div className="flex flex-wrap gap-3">
            <input
              className="pos-search-input flex-1"
              placeholder="Search medicine brand or generic salt..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                loadStore(branchId, e.target.value, category);
              }}
            />
          </div>
          <div className="pos-cat-pills">
            {["ALL", ...(store.categories || [])].map((cat: string) => (
              <button
                key={cat}
                type="button"
                className={`cat-pill ${category === cat ? "active" : ""}`}
                onClick={() => {
                  setCategory(cat);
                  loadStore(branchId, search, cat);
                }}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            {(store.catalog || []).map((med: any) => (
              <div key={med._id} className="panel-card flex flex-col justify-between gap-3">
                <div>
                  <div className="flex justify-between items-start gap-2">
                    <div>
                      <h3 className="font-extrabold text-base">{med.brandName}</h3>
                      <p className="text-xs text-[var(--ink)]/65">
                        {med.genericName} · {med.strength} ({med.dosageForm})
                      </p>
                    </div>
                    <span className={`badge ${med.requiresPrescription ? "badge-tomato" : "badge-sage"}`}>
                      {med.requiresPrescription ? "Rx Required" : "OTC"}
                    </span>
                  </div>
                  {med.description && <p className="text-xs text-[var(--ink)]/70 mt-2">{med.description}</p>}
                </div>
                <div className="flex justify-between items-center pt-2 border-t border-[var(--ink)]/10">
                  <div>
                    <div className="text-lg font-extrabold text-[var(--margin)]">PKR {med.sellingPrice}</div>
                    <div className="text-[11px] font-bold text-[var(--ink)]/60">{med.availabilityLabel}</div>
                  </div>
                  <button
                    type="button"
                    disabled={!med.inStock}
                    onClick={() => addToCart(med)}
                    className={`saas-btn ${med.inStock ? "saas-btn-ink" : "saas-btn-outline opacity-50"}`}
                  >
                    + Add to Cart
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Cart & Checkout */}
        <aside className="panel-card h-fit space-y-4">
          <div className="flex items-center justify-between border-b border-[var(--ink)]/10 pb-3">
            <h2 className="font-extrabold uppercase flex items-center gap-2">
              <ShoppingBag className="w-4 h-4 text-[var(--margin)]" /> Your Order Cart
            </h2>
            <span className="badge badge-butter">{cart.length} items</span>
          </div>

          {cart.length === 0 ? (
            <p className="text-xs text-[var(--ink)]/60 py-6 text-center">Add medicines from the catalogue to start an order.</p>
          ) : (
            <div className="space-y-2">
              {cart.map((c) => (
                <div key={c.medicineId} className="flex justify-between items-center p-2 rounded-lg bg-[var(--surface-2)]">
                  <div className="text-xs">
                    <div className="font-bold">
                      {c.brandName} {c.requiresPrescription && <span className="text-[var(--margin)]">(Rx)</span>}
                    </div>
                    <div>PKR {c.sellingPrice} × {c.quantity}</div>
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
                    <span className="text-xs font-bold">{c.quantity}</span>
                    <button
                      type="button"
                      className="qty-btn"
                      onClick={() =>
                        setCart((p) => p.map((i) => (i.medicineId === c.medicineId ? { ...i, quantity: i.quantity + 1 } : i)))
                      }
                    >
                      +
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {needsRx && (
            <div
              className="p-3 rounded-lg border space-y-2"
              style={{ backgroundColor: "var(--warn-soft)", borderColor: "var(--warn)" }}
            >
              <div className="flex items-center gap-1.5 text-xs font-bold" style={{ color: "var(--warn)" }}>
                <AlertTriangle className="w-4 h-4" /> Prescription Upload Required
              </div>
              {(!user || user.actorType !== "CUSTOMER") && (
                <div className="text-xs">
                  Please{" "}
                  <Link
                    to={`/customer/login?redirect=${encodeURIComponent(`/store/${slug}`)}`}
                    className="font-bold underline"
                    style={{ color: "var(--accent)" }}
                  >
                    sign in as Patient/Customer
                  </Link>{" "}
                  to upload your Rx (your cart stays saved).
                </div>
              )}
              <input
                type="file"
                accept="image/*,.pdf"
                className="text-xs w-full"
                onChange={(e) => setRxFile(e.target.files?.[0] || null)}
              />
              <button
                type="button"
                disabled={!rxFile || uploadingRx}
                onClick={handleUploadRx}
                className="saas-btn saas-btn-ink w-full"
              >
                <Upload className="w-3.5 h-3.5" />
                {prescriptionId ? "Prescription Attached ✓" : uploadingRx ? "Uploading..." : "Upload Prescription"}
              </button>
            </div>
          )}

          <form onSubmit={handleCheckout} className="space-y-3 pt-2 border-t border-[var(--ink)]/10">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                className={`pay-btn ${fulfillmentType === "DELIVERY" ? "active" : ""}`}
                onClick={() => setFulfillmentType("DELIVERY")}
              >
                Home Delivery
              </button>
              <button
                type="button"
                className={`pay-btn ${fulfillmentType === "PICKUP" ? "active" : ""}`}
                onClick={() => setFulfillmentType("PICKUP")}
              >
                Store Pickup
              </button>
            </div>

            {fulfillmentType === "DELIVERY" && (
              <div className="space-y-2">
                <input
                  className="mini-input"
                  required
                  placeholder="Recipient name"
                  value={address.recipientName}
                  onChange={(e) => setAddress({ ...address, recipientName: e.target.value })}
                />
                <input
                  className="mini-input"
                  required
                  placeholder="Mobile (+92 3xx ...)"
                  value={address.phone}
                  onChange={(e) => setAddress({ ...address, phone: e.target.value })}
                />
                <input
                  className="mini-input"
                  required
                  placeholder="Street address"
                  value={address.street}
                  onChange={(e) => setAddress({ ...address, street: e.target.value })}
                />
              </div>
            )}

            <select
              className="mini-input"
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value as any)}
            >
              <option value="COD">Cash on Delivery</option>
              <option value="PAY_AT_PHARMACY">Pay at Pharmacy Counter</option>
              <option value="MANUAL_TRANSFER">Manual Bank/JazzCash Transfer</option>
            </select>

            <div className="totals-box text-xs pt-2">
              <div className="totals-row"><span>Subtotal</span><span>PKR {subtotal}</span></div>
              <div className="totals-row"><span>Delivery</span><span>PKR {deliveryFee}</span></div>
              <div className="totals-row grand"><span>Total</span><span>PKR {subtotal + deliveryFee}</span></div>
            </div>

            <button type="submit" disabled={submitting || !cart.length} className="saas-btn saas-btn-tomato w-full h-10">
              {submitting ? "Placing Order..." : "Confirm Order"}
            </button>
          </form>
        </aside>
      </div>
    </PublicLayout>
  );
};

import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { PublicLayout } from "../../components/PublicLayout";
import { apiRequest } from "../../services/api";
import { useToast } from "../../components/ToastProvider";
import { CheckCircle2, ShieldCheck, Zap, Bot, MessageSquare, Building2 } from "lucide-react";

export const AboutPage: React.FC = () => (
  <PublicLayout>
    <section className="max-w-5xl mx-auto px-4 py-16 space-y-10">
      <div className="space-y-4">
        <span className="badge badge-butter">About Sehat Stock</span>
        <h1 className="text-4xl sm:text-5xl font-extrabold uppercase tracking-tight">
          Built for Pakistani Pharmacies, From Counter POS to Patient Care
        </h1>
        <p className="font-playfair text-xl text-[var(--ink)]/80 leading-relaxed">
          Sehat Stock unifies high-speed counter billing, strict First-Expired First-Out (FEFO) batch safety, multi-branch SaaS governance, a verified customer prescription portal, and real-time Chatwoot + WAHA WhatsApp + n8n AI automation.
        </p>
      </div>
      <div className="grid sm:grid-cols-3 gap-5">
        <div className="panel-card space-y-2">
          <ShieldCheck className="w-7 h-7 text-[var(--margin)]" />
          <h3 className="font-bold uppercase text-base">Zero Expired Dispensing</h3>
          <p className="text-sm text-[var(--ink)]/70">Automated FEFO batch selection and hard backend blocking prevent expired stock from ever reaching patients.</p>
        </div>
        <div className="panel-card space-y-2">
          <Building2 className="w-7 h-7 text-[var(--ink)]" />
          <h3 className="font-bold uppercase text-base">True Multi-Tenant SaaS</h3>
          <p className="text-sm text-[var(--ink)]/70">Every pharmacy operates in an isolated tenant boundary with role-based permissions across owners, pharmacists, and cashiers.</p>
        </div>
        <div className="panel-card space-y-2">
          <MessageSquare className="w-7 h-7 text-[var(--margin)]" />
          <h3 className="font-bold uppercase text-base">Omnichannel Support</h3>
          <p className="text-sm text-[var(--ink)]/70">Website live chat and WhatsApp messages converge in Chatwoot, backed by safe n8n + Gemini triage and human escalation.</p>
        </div>
      </div>
    </section>
  </PublicLayout>
);

export const FeaturesPage: React.FC = () => {
  const features = [
    { icon: Zap, title: "4-Second FEFO POS", desc: "Barcode scanning, automatic earliest-valid batch selection, owner-authorized discount overrides, and 80mm thermal receipts." },
    { icon: ShieldCheck, title: "Prescription Verification", desc: "Private Rx file storage, pharmacist review queue, and strict blocking of Rx-only online orders until approved." },
    { icon: Bot, title: "3 Controlled AI Engines", desc: "Semantic medicine search, operational MongoDB tool-calling assistant, and 30-day velocity restock PO automation." },
    { icon: MessageSquare, title: "Chatwoot + WAHA + n8n", desc: "Real support inbox, WhatsApp notifications via WAHA, and importable n8n workflows with medical safety escalation." },
  ];
  return (
    <PublicLayout>
      <section className="max-w-6xl mx-auto px-4 py-16 space-y-10">
        <div className="text-center max-w-2xl mx-auto space-y-3">
          <span className="badge badge-sky">Platform Capabilities</span>
          <h1 className="text-4xl font-extrabold uppercase">Everything Your Pharmacy Runs Every Shift</h1>
        </div>
        <div className="grid sm:grid-cols-2 gap-6">
          {features.map((f) => (
            <div key={f.title} className="panel-card flex gap-4 items-start">
              <div className="p-3 rounded-xl bg-[var(--hl)]">
                <f.icon className="w-6 h-6 text-[var(--ink)]" />
              </div>
              <div>
                <h3 className="font-bold uppercase text-lg">{f.title}</h3>
                <p className="text-sm text-[var(--ink)]/75 mt-1">{f.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </section>
    </PublicLayout>
  );
};

export const SolutionsPage: React.FC = () => (
  <PublicLayout>
    <section className="max-w-6xl mx-auto px-4 py-16 space-y-8">
      <h1 className="text-4xl font-extrabold uppercase">Tailored Pharmacy Solutions</h1>
      <div className="grid md:grid-cols-3 gap-6">
        <div className="kpi-card k-butter">
          <span className="kpi-label">Independent Pharmacies</span>
          <h3 className="text-xl font-extrabold mt-1">Single-Counter Speed</h3>
          <p className="text-sm mt-2">Fast POS billing, batch expiry alerts, supplier ledgers, and traceable returns in minutes.</p>
        </div>
        <div className="kpi-card k-sky">
          <span className="kpi-label">Multi-Branch Chains</span>
          <h3 className="text-xl font-extrabold mt-1">Centralized Control</h3>
          <p className="text-sm mt-2">Monitor branch revenue, staff permissions, purchase approvals, and consolidated valuation from one console.</p>
        </div>
        <div className="kpi-card k-sage">
          <span className="kpi-label">Digital Care</span>
          <h3 className="text-xl font-extrabold mt-1">Online Storefront &amp; Rx</h3>
          <p className="text-sm mt-2">Every pharmacy gets `/store/your-slug` with live branch stock, Rx upload, delivery tracking, and WhatsApp updates.</p>
        </div>
      </div>
    </section>
  </PublicLayout>
);

export const PricingPage: React.FC = () => {
  const [plans, setPlans] = useState<any[]>([]);
  const [annual, setAnnual] = useState(false);

  useEffect(() => {
    apiRequest<{ data: any[] }>("/storefront/plans")
      .then((res) => setPlans(res.data || []))
      .catch(() => {});
  }, []);

  return (
    <PublicLayout>
      <section className="max-w-7xl mx-auto px-4 py-16 space-y-10">
        <div className="text-center space-y-3">
          <span className="badge badge-butter">Demo Pricing (PKR)</span>
          <h1 className="text-4xl font-extrabold uppercase">Simple SaaS Plans for Every Pharmacy</h1>
          <p className="text-sm text-[var(--ink)]/70">
            All prices shown in PKR are configurable demonstration pricing until commercial launch.
          </p>
          <div className="inline-flex bg-white p-1 rounded-lg border border-[var(--ink)]/15 mt-2">
            <button
              type="button"
              onClick={() => setAnnual(false)}
              className={`px-4 py-1.5 rounded-md text-xs font-bold uppercase ${!annual ? "bg-[var(--ink)] text-[var(--surface-2)]" : ""}`}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => setAnnual(true)}
              className={`px-4 py-1.5 rounded-md text-xs font-bold uppercase ${annual ? "bg-[var(--ink)] text-[var(--surface-2)]" : ""}`}
            >
              Annual (Save 2 Months)
            </button>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {plans.map((p) => {
            const price = annual ? p.annualPricePkr : p.monthlyPricePkr;
            return (
              <div
                key={p._id || p.code}
                className={`panel-card flex flex-col justify-between gap-5 ${
                  p.code === "PROFESSIONAL" ? "border-2 border-[var(--margin)]" : ""
                }`}
              >
                <div className="space-y-3">
                  <div className="flex justify-between items-center">
                    <h3 className="font-extrabold uppercase text-lg">{p.name}</h3>
                    {p.code === "PROFESSIONAL" && <span className="badge badge-tomato">Popular</span>}
                  </div>
                  <div className="text-3xl font-extrabold text-[var(--margin)]">
                    {price === 0 ? "Free" : `PKR ${Number(price).toLocaleString()}`}
                    {price > 0 && (
                      <span className="text-xs text-[var(--ink)]/60 font-semibold">/{annual ? "yr" : "mo"}</span>
                    )}
                  </div>
                  <p className="text-xs text-[var(--ink)]/70">{p.description}</p>
                  <ul className="space-y-2 pt-2 border-t border-[var(--ink)]/10">
                    {(p.features || []).map((f: string) => (
                      <li key={f} className="flex items-center gap-2 text-xs font-semibold">
                        <CheckCircle2 className="w-4 h-4 text-[#2f855a] shrink-0" />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <Link
                  to={`/register-pharmacy?plan=${p.code}`}
                  className="saas-btn saas-btn-tomato w-full"
                >
                  Start with {p.name}
                </Link>
              </div>
            );
          })}
        </div>
      </section>
    </PublicLayout>
  );
};

export const ContactPage: React.FC = () => {
  const { showToast } = useToast();
  const [submitted, setSubmitted] = useState(false);

  return (
    <PublicLayout>
      <section className="max-w-3xl mx-auto px-4 py-16 space-y-6">
        <h1 className="text-4xl font-extrabold uppercase">Contact Sehat Stock</h1>
        <p className="text-sm text-[var(--ink)]/75">
          Questions about onboarding your pharmacy chain, WhatsApp WAHA setup, or university evaluation? Reach out below.
        </p>
        <form
          className="panel-card space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            setSubmitted(true);
            showToast("Inquiry received! Our team will respond shortly.", "success");
          }}
        >
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="form-field">
              <label>Your Name</label>
              <input className="mini-input" required placeholder="Dr. Hamza Malik" />
            </div>
            <div className="form-field">
              <label>Email</label>
              <input type="email" className="mini-input" required placeholder="owner@pharmacy.pk" />
            </div>
          </div>
          <div className="form-field">
            <label>Message</label>
            <textarea className="mini-input h-28 py-2" required placeholder="Tell us about your pharmacy branches..." />
          </div>
          <button type="submit" className="saas-btn saas-btn-tomato">
            {submitted ? "Sent ✓" : "Send Message"}
          </button>
        </form>
      </section>
    </PublicLayout>
  );
};

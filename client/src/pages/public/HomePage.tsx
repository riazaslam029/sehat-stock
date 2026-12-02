import React, { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { DrawSVGPlugin } from "gsap/DrawSVGPlugin";
import Lenis from "lenis";
import {
  ShieldCheck,
  ShoppingCart,
  Clock,
  Package,
  BarChart3,
  Building2,
  MessageSquare,
  Bot,
  FileCheck2,
  ArrowRight,
  Check,
  ChevronDown,
  Sparkles,
  Store,
  Lock,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { BrandLogo, ThemeToggleButton } from "../../components/PublicLayout";

const DRAW_LINES = [
  "M5 20.9999C26.7762 16.2245 49.5532 11.5572 71.7979 14.6666C84.9553 16.5057 97.0392 21.8432 109.987 24.3888C116.413 25.6523 123.012 25.5143 129.042 22.6388C135.981 19.3303 142.586 15.1422 150.092 13.3333C156.799 11.7168 161.702 14.6225 167.887 16.8333C181.562 21.7212 194.975 22.6234 209.252 21.3888C224.678 20.0548 239.912 17.991 255.42 18.3055C272.027 18.6422 288.409 18.867 305 17.9999",
  "M4.99805 20.9998C65.6267 17.4649 126.268 13.845 187.208 12.8887C226.483 12.2723 265.751 13.2796 304.998 13.9998",
];

const PREVIEW_TABS = [
  { id: "pos", label: "POS & FEFO" },
  { id: "expiry", label: "Expiry Shield" },
  { id: "ai", label: "AI & WhatsApp" },
] as const;

const PLANS = [
  {
    name: "Starter Free",
    monthly: 0,
    annual: 0,
    branches: "1 Branch",
    users: "3 Staff Accounts",
    skus: "Up to 1,000 SKUs",
    features: ["FEFO Counter POS", "80mm Thermal Receipts", "Basic Expiry Alerts"],
    featured: false,
  },
  {
    name: "Growth",
    monthly: 7500,
    annual: 6000,
    branches: "Up to 2 Branches",
    users: "10 Staff Accounts",
    skus: "10,000 SKUs",
    features: ["Online Customer Storefront", "Pharmacist Rx Queue", "Sales & Return Ledger"],
    featured: false,
  },
  {
    name: "Pro Multi-Branch",
    monthly: 15500,
    annual: 12400,
    branches: "Up to 5 Branches",
    users: "25 Staff Accounts",
    skus: "Unlimited SKUs",
    features: ["Chatwoot + WAHA WhatsApp", "n8n AI Restock Workflows", "8-Role RBAC Permissions"],
    featured: true,
  },
  {
    name: "Enterprise",
    monthly: 29000,
    annual: 23200,
    branches: "Unlimited Branches",
    users: "Unlimited Users",
    skus: "Dedicated Cluster",
    features: ["Custom ERP & Webhook Hooks", "Audit Trail Exports", "Priority Clinical SLA"],
    featured: false,
  },
];

const FAQS = [
  {
    q: "How does Sehat Stock prevent dispensing expired medicines?",
    a: "Every SKU tracks batch-level manufacture and expiry dates. At POS checkout, the MongoDB transactional engine automatically deducts from the earliest valid non-expired batch (FEFO) and blocks expired batches.",
  },
  {
    q: "How do Chatwoot, WAHA WhatsApp, and n8n work together?",
    a: "Customers message your pharmacy on WhatsApp (via WAHA) or use the live web widget (Chatwoot). n8n workflows automate order notifications, 30-day expiry alerts, daily executive summaries, and AI-assisted restock approvals.",
  },
  {
    q: "Can customers order online and upload doctor prescriptions (Rx)?",
    a: "Yes. Every pharmacy tenant receives a dedicated public storefront URL (/store/:slug) and Customer Portal (/portal) with private server-side Rx upload verification before pharmacist fulfillment.",
  },
  {
    q: "Are tenant pharmacy records strictly isolated in MongoDB?",
    a: "Yes. Every document is scoped with a verified tenantId on the Express API layer with strict RBAC across all 8 roles (Super Admin down to Customer).",
  },
];

export const HomePage: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const rootRef = useRef<HTMLDivElement>(null);

  const [activeModuleIdx, setActiveModuleIdx] = useState(0);
  const [previewTab, setPreviewTab] = useState<(typeof PREVIEW_TABS)[number]["id"]>("pos");
  const [annualBilling, setAnnualBilling] = useState(true);
  const [openFaq, setOpenFaq] = useState(0);

  const launchDestination = (adminTab?: string) => {
    if (user?.actorType === "USER" && user.role !== "PLATFORM_SUPER_ADMIN") {
      if (adminTab === "pos" && user.role !== "PHARMACY_OWNER" && !user.permissions.includes("POS")) {
        navigate("/app/inventory");
      } else {
        navigate(adminTab ? `/app/${adminTab}` : user.permissions.includes("POS") ? "/app/pos" : "/app/inventory");
      }
    } else if (user?.role === "PLATFORM_SUPER_ADMIN") {
      navigate("/super-admin");
    } else {
      navigate("/login");
    }
  };

  useEffect(() => {
    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let lenisInstance: Lenis | null = null;
    const ctx = gsap.context(() => {
      try {
        gsap.registerPlugin(ScrollTrigger, DrawSVGPlugin);
      } catch {}

      // DrawSVG Hover Lines inside Floating Pill Nav
      let variantIdx = 0;
      document.querySelectorAll<HTMLElement>("[data-draw-line]").forEach((el) => {
        const box = el.querySelector<HTMLElement>(".draw-line-box");
        if (!box) return;
        const createSvg = () => {
          const d = DRAW_LINES[variantIdx % DRAW_LINES.length];
          variantIdx++;
          box.innerHTML = `<svg viewBox="0 0 310 40" preserveAspectRatio="none"><path d="${d}" fill="none" stroke="currentColor" stroke-width="10" stroke-linecap="round"/></svg>`;
          return box.querySelector("path");
        };
        el.addEventListener("mouseenter", () => {
          const path = createSvg();
          if (path) {
            gsap.set(path, { drawSVG: "0%" });
            gsap.to(path, { drawSVG: "100%", duration: 0.38, ease: "power2.inOut" });
          }
        });
        el.addEventListener("mouseleave", () => {
          const path = box.querySelector("path");
          if (!path) return;
          gsap.to(path, {
            drawSVG: "100% 100%",
            duration: 0.3,
            ease: "power2.inOut",
            onComplete: () => {
              box.innerHTML = "";
            },
          });
        });
      });

      // Smooth Lenis Scrolling
      if (!prefersReduced) {
        lenisInstance = new Lenis({ lerp: 0.14, wheelMultiplier: 1.1 });
        lenisInstance.on("scroll", ScrollTrigger.update);
        gsap.ticker.add((time) => lenisInstance?.raf(time * 1000));
        gsap.ticker.lagSmoothing(0);
      }

      // Tilted Marquee Loop
      const scrollEl = document.getElementById("marqueeScroll");
      const col = document.getElementById("marqueeCollection");
      if (scrollEl && col && !prefersReduced) {
        if (scrollEl.children.length === 1) {
          scrollEl.appendChild(col.cloneNode(true));
          scrollEl.appendChild(col.cloneNode(true));
        }
        const collections = scrollEl.querySelectorAll(".marquee-collection");
        gsap.set(collections, { xPercent: 0 });
        gsap.to(collections, { xPercent: -100, duration: 22, ease: "none", repeat: -1 });
      }
    }, rootRef);

    return () => {
      ctx.revert();
      lenisInstance?.destroy();
    };
  }, []);

  return (
    <div ref={rootRef} className="min-h-screen flex flex-col" style={{ color: "var(--ink)" }}>
      {/* EXAM-INSPIRED FLOATING PILL NAVBAR IN UNIQUE INDIGO THEME */}
      <nav className="site-nav" aria-label="Primary Navigation">
        <BrandLogo />

        <div className="nav-center-pill">
          <Link to="/features" className="nav-link" data-draw-line>
            <span>Features</span>
            <span className="draw-line-box" />
          </Link>
          <Link to="/stores" className="nav-link" data-draw-line>
            <span>Storefronts</span>
            <span className="draw-line-box" />
          </Link>
          <Link to="/pricing" className="nav-link" data-draw-line>
            <span>Pricing</span>
            <span className="draw-line-box" />
          </Link>
          <button type="button" className="nav-link" data-draw-line onClick={() => launchDestination("pos")}>
            <span>POS App</span>
            <span className="draw-line-box" />
          </button>
          <button type="button" className="nav-link" data-draw-line onClick={() => launchDestination("dashboard")}>
            <span>Admin</span>
            <span className="draw-line-box" />
          </button>
        </div>

        <div className="flex items-center gap-2">
          <ThemeToggleButton />
          <Link
            to="/customer/login"
            className="hidden sm:inline-flex nav-launch-btn"
            style={{ backgroundColor: "var(--accent)", color: "#ffffff" }}
          >
            <span>Customer Portal</span>
          </Link>
          <button type="button" className="nav-launch-btn" onClick={() => launchDestination("pos")}>
            <span className="nav-dot" />
            <span>{user ? "Open App" : "Sign In"}</span>
          </button>
        </div>
      </nav>

      <main className="flex-1">
        {/* SECTION 1: EXAM-UI INSPIRED CLINICAL HERO WITH GRID PAPER, MARGIN RULE & MARQUEE */}
        <section className="hero" id="hero">
          <div className="hero-margin-rule" aria-hidden="true" />

          <div className="hero-content">
            <div className="hero-eyebrow">
              <span className="nav-dot" />
              <span>MULTI-TENANT PHARMACY POS · FEFO &amp; AI AUTOMATION</span>
            </div>

            <h1 className="h-hero">
              Stock that
              <br />
              <span className="hl-swipe">never</span> <span className="scribble">stops</span>
            </h1>

            <p className="editorial-p" style={{ maxWidth: "42rem" }}>
              Atomic FEFO counter billing, pharmacist Rx verification, online customer storefronts, Chatwoot + WAHA WhatsApp messaging, and n8n AI restocking in one unified MongoDB platform.
            </p>

            <div className="flex flex-wrap gap-3.5 justify-center">
              <button type="button" className="hero-cta-primary" onClick={() => launchDestination("pos")}>
                Open POS Terminal →
              </button>
              <Link to="/store/central-health-pharmacy" className="hero-cta-secondary">
                Order Medicines Online
              </Link>
              <Link to="/register-pharmacy" className="hero-cta-secondary">
                Register Pharmacy
              </Link>
            </div>
          </div>

          <div className="marquee-wrap" id="clientMarquee" aria-hidden="true">
            <div className="marquee-scroll" id="marqueeScroll">
              <div className="marquee-collection" id="marqueeCollection">
                <div className="marquee-item"><span>● 4-SECOND FEFO POS</span></div>
                <div className="marquee-item"><span>● ZERO EXPIRED DISPENSING</span></div>
                <div className="marquee-item"><span>● PHARMACIST RX REVIEW</span></div>
                <div className="marquee-item"><span>● CHATWOOT + WAHA WHATSAPP</span></div>
                <div className="marquee-item"><span>● N8N AI RESTOCK APPROVAL</span></div>
                <div className="marquee-item"><span>● MULTI-TENANT MONGODB SAAS</span></div>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 2: INTERACTIVE CORE MODULES WORKBENCH (NO 3D WIREFRAME STACK OR STICKER BADGE) */}
        <section className="modules-section" id="modules">
          <div className="max-w-7xl mx-auto">
            <div className="grid lg:grid-cols-12 gap-10 items-start">
              <div className="lg:col-span-5 margin-line pl-6 space-y-5">
                <div>
                  <p className="eyebrow-s">01–05 // INTERACTIVE MODULE WORKBENCH</p>
                  <h2 className="h-section">
                    Core <span className="hl">modules</span>
                  </h2>
                  <p className="text-sm leading-relaxed" style={{ color: "var(--muted)" }}>
                    Select any module to inspect live clinical workflows or open the full interactive screen directly.
                  </p>
                </div>

                <div className="space-y-2.5">
                  {[
                    {
                      idx: 0,
                      code: "01",
                      title: "Fast FEFO POS Terminal",
                      desc: "Barcode checkout, auto oldest-batch picking, Hold/Resume bills & 80mm printing.",
                      action: () => launchDestination("pos"),
                    },
                    {
                      idx: 1,
                      code: "02",
                      title: "Batch & Expiry Intelligence",
                      desc: "90/30/7-day warning radar with strict block on expired lots at counter billing.",
                      action: () => launchDestination("inventory"),
                    },
                    {
                      idx: 2,
                      code: "03",
                      title: "Storefront & Rx Portal",
                      desc: "Public pharmacy storefront (/store/:slug) & private server-side Rx review.",
                      action: () => navigate("/store/central-health-pharmacy"),
                    },
                    {
                      idx: 3,
                      code: "04",
                      title: "n8n AI Restock Workflows",
                      desc: "Demand insights & human-approved restock PO automation across suppliers.",
                      action: () => launchDestination("automation"),
                    },
                    {
                      idx: 4,
                      code: "05",
                      title: "Chatwoot & WAHA WhatsApp",
                      desc: "Two-way WhatsApp order updates & live web widget connected to pharmacy orders.",
                      action: () => launchDestination("integrations"),
                    },
                  ].map((m) => {
                    const active = activeModuleIdx === m.idx;
                    return (
                      <button
                        key={m.code}
                        type="button"
                        onClick={() => setActiveModuleIdx(m.idx)}
                        className="w-full text-left p-4 rounded-xl border transition-all flex items-start justify-between gap-3"
                        style={{
                          backgroundColor: active ? "var(--surface-2)" : "var(--surface)",
                          borderColor: active ? "var(--accent)" : "var(--line)",
                          boxShadow: active ? "0 6px 20px -10px rgba(79, 70, 229, 0.35)" : "none",
                        }}
                      >
                        <div className="flex items-start gap-3">
                          <span
                            className="px-2.5 py-1 rounded-lg font-mono text-xs font-bold shrink-0"
                            style={{
                              backgroundColor: active ? "var(--accent)" : "var(--surface-2)",
                              color: active ? "#ffffff" : "var(--muted)",
                            }}
                          >
                            {m.code}
                          </span>
                          <div>
                            <div className="font-archivo font-bold text-sm" style={{ color: "var(--ink)" }}>
                              {m.title}
                            </div>
                            <div className="text-xs mt-1 leading-relaxed" style={{ color: "var(--muted)" }}>
                              {m.desc}
                            </div>
                          </div>
                        </div>
                        <ArrowRight
                          className="w-4 h-4 shrink-0 mt-1 transition-transform"
                          style={{
                            color: active ? "var(--accent)" : "var(--muted)",
                            transform: active ? "translateX(2px)" : "none",
                          }}
                        />
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="lg:col-span-7">
                <div
                  className="rounded-2xl border overflow-hidden shadow-xl"
                  style={{ backgroundColor: "var(--surface)", borderColor: "var(--line-strong)" }}
                >
                  <div
                    className="px-5 py-4 border-b flex flex-wrap items-center justify-between gap-3"
                    style={{ background: "linear-gradient(135deg, #0f102b 0%, #312e81 100%)", color: "#ffffff" }}
                  >
                    <div>
                      <div className="text-[11px] font-mono uppercase tracking-wider text-emerald-300">
                        Live Module Spotlight
                      </div>
                      <h3 className="font-archivo text-lg font-bold mt-0.5">
                        {
                          [
                            "01 · Fast FEFO POS Terminal",
                            "02 · Batch & Expiry Intelligence",
                            "03 · Customer Storefront & Rx Portal",
                            "04 · n8n AI Restock Workflows",
                            "05 · Chatwoot & WAHA WhatsApp",
                          ][activeModuleIdx]
                        }
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const targets = [
                          () => launchDestination("pos"),
                          () => launchDestination("inventory"),
                          () => navigate("/store/central-health-pharmacy"),
                          () => launchDestination("automation"),
                          () => launchDestination("integrations"),
                        ];
                        targets[activeModuleIdx]();
                      }}
                      className="px-4 py-2 rounded-lg text-xs font-bold text-[#0f102b] bg-[#34d399] hover:opacity-95 transition"
                    >
                      Open Module →
                    </button>
                  </div>

                  <div className="p-6 space-y-4">
                    {activeModuleIdx === 0 && (
                      <>
                        <div className="grid sm:grid-cols-3 gap-3 text-xs">
                          <div className="p-3.5 rounded-xl border" style={{ backgroundColor: "var(--surface-2)", borderColor: "var(--line)" }}>
                            <div style={{ color: "var(--muted)" }} className="font-bold">Barcode Scan</div>
                            <div className="font-archivo text-base font-extrabold mt-1">Enter-to-Add</div>
                            <div className="text-[11px] mt-0.5" style={{ color: "var(--ok)" }}>USB &amp; SKU Match</div>
                          </div>
                          <div className="p-3.5 rounded-xl border" style={{ backgroundColor: "var(--surface-2)", borderColor: "var(--line)" }}>
                            <div style={{ color: "var(--muted)" }} className="font-bold">FEFO Guarantee</div>
                            <div className="font-archivo text-base font-extrabold mt-1">Auto Deduct</div>
                            <div className="text-[11px] mt-0.5" style={{ color: "var(--accent)" }}>MongoDB ACID</div>
                          </div>
                          <div className="p-3.5 rounded-xl border" style={{ backgroundColor: "var(--surface-2)", borderColor: "var(--line)" }}>
                            <div style={{ color: "var(--muted)" }} className="font-bold">Queue Control</div>
                            <div className="font-archivo text-base font-extrabold mt-1">Hold &amp; Print</div>
                            <div className="text-[11px] mt-0.5" style={{ color: "var(--ok)" }}>80mm Thermal Ready</div>
                          </div>
                        </div>
                        <div className="space-y-2 text-xs">
                          <div className="p-3 rounded-xl border flex justify-between items-center" style={{ borderColor: "var(--line)" }}>
                            <span><strong>Augmentin 625mg</strong> · Co-Amoxiclav · Batch AUG-25X</span>
                            <span className="badge badge-butter">PKR 360</span>
                          </div>
                          <div className="p-3 rounded-xl border flex justify-between items-center" style={{ borderColor: "var(--line)" }}>
                            <span><strong>Lantus SoloStar</strong> · Cold-Chain 2–8°C · Batch LAN-26F</span>
                            <span className="badge badge-sage">PKR 1,790</span>
                          </div>
                        </div>
                      </>
                    )}

                    {activeModuleIdx === 1 && (
                      <div className="space-y-3 text-xs">
                        <div className="p-3.5 rounded-xl border flex justify-between items-center" style={{ backgroundColor: "var(--danger-soft)", borderColor: "rgba(225,29,72,0.3)" }}>
                          <div>
                            <div className="font-bold" style={{ color: "var(--danger)" }}>Expired Lot Blocked — Risek 40mg (RIS-24OLD)</div>
                            <div style={{ color: "var(--danger)" }}>POS prevents dispensing expired stock automatically.</div>
                          </div>
                          <span className="badge badge-tomato">LOCKED</span>
                        </div>
                        <div className="p-3.5 rounded-xl border flex justify-between items-center" style={{ backgroundColor: "var(--warn-soft)", borderColor: "rgba(180,83,9,0.28)" }}>
                          <div>
                            <div className="font-bold" style={{ color: "var(--warn)" }}>Expiring Within 30d — Augmentin (AUG-25X)</div>
                            <div style={{ color: "var(--warn)" }}>Prioritized first at checkout before fresher lots.</div>
                          </div>
                          <span className="badge badge-pink">FEFO #1</span>
                        </div>
                        <div className="p-3.5 rounded-xl border flex justify-between items-center" style={{ backgroundColor: "var(--ok-soft)", borderColor: "rgba(16,185,129,0.28)" }}>
                          <div>
                            <div className="font-bold" style={{ color: "var(--ok)" }}>Fresh Stock Verified — Panadol Extra (PAN-26C)</div>
                            <div style={{ color: "var(--ok)" }}>180 strips available across Gulberg &amp; DHA branches.</div>
                          </div>
                          <span className="badge badge-sage">SAFE</span>
                        </div>
                      </div>
                    )}

                    {activeModuleIdx === 2 && (
                      <div className="space-y-3 text-xs">
                        <div className="p-4 rounded-xl border" style={{ backgroundColor: "var(--surface-2)", borderColor: "var(--line)" }}>
                          <div className="font-bold text-sm">Branded Tenant Storefront (/store/central-health-pharmacy)</div>
                          <p className="mt-1" style={{ color: "var(--muted)" }}>
                            Patients search real branch availability, upload private doctor prescriptions (Rx), and track order verification in real time.
                          </p>
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                          <div className="p-3 rounded-xl border" style={{ borderColor: "var(--line)" }}>
                            <div className="font-bold">Private Server-Side Rx</div>
                            <div className="mt-1" style={{ color: "var(--muted)" }}>Authenticated file streaming for pharmacists only.</div>
                          </div>
                          <div className="p-3 rounded-xl border" style={{ borderColor: "var(--line)" }}>
                            <div className="font-bold">Order Tracking</div>
                            <div className="mt-1" style={{ color: "var(--muted)" }}>Pending Review → Approved → Ready / Dispatched.</div>
                          </div>
                        </div>
                      </div>
                    )}

                    {activeModuleIdx === 3 && (
                      <div className="space-y-3 text-xs">
                        <div className="p-4 rounded-xl border" style={{ backgroundColor: "var(--accent-soft)", borderColor: "rgba(79,70,229,0.3)" }}>
                          <div className="font-bold text-sm" style={{ color: "var(--accent)" }}>Human-Gated n8n Restock Pipelines</div>
                          <p className="mt-1" style={{ color: "var(--ink-2)" }}>
                            AI analyzes low-stock thresholds, supplier lead times, and sales velocity, creating draft Purchase Orders that Owners approve with 1 click.
                          </p>
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                          <div className="p-3 rounded-xl border" style={{ borderColor: "var(--line)" }}>
                            <div className="font-bold">Semantic AI Finder</div>
                            <div className="mt-1" style={{ color: "var(--muted)" }}>Query by symptom, therapeutic class, or generic salt.</div>
                          </div>
                          <div className="p-3 rounded-xl border" style={{ borderColor: "var(--line)" }}>
                            <div className="font-bold">Controlled Copilot</div>
                            <div className="mt-1" style={{ color: "var(--muted)" }}>Safe tenant-scoped MongoDB analytics answers.</div>
                          </div>
                        </div>
                      </div>
                    )}

                    {activeModuleIdx === 4 && (
                      <div className="space-y-3 text-xs">
                        <div className="p-4 rounded-xl border" style={{ backgroundColor: "var(--mint-soft)", borderColor: "rgba(16,185,129,0.3)" }}>
                          <div className="font-bold text-sm" style={{ color: "var(--ok)" }}>Chatwoot Inbox + WAHA WhatsApp Container</div>
                          <p className="mt-1" style={{ color: "var(--ink-2)" }}>
                            Every customer order and WhatsApp inquiry creates a traceable support thread inside Chatwoot with automated order status callbacks.
                          </p>
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                          <div className="p-3 rounded-xl border" style={{ borderColor: "var(--line)" }}>
                            <div className="font-bold">5 n8n Workflows Ready</div>
                            <div className="mt-1" style={{ color: "var(--muted)" }}>Order alerts, expiry digests, daily summaries &amp; AI triage.</div>
                          </div>
                          <div className="p-3 rounded-xl border" style={{ borderColor: "var(--line)" }}>
                            <div className="font-bold">HMAC Signed Webhooks</div>
                            <div className="mt-1" style={{ color: "var(--muted)" }}>Verified signature headers between services.</div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 3: INTERACTIVE LIVE WORKSPACE PREVIEW (FROM FRIEND SAAS MIX) */}
        <section
          className="py-20"
          style={{
            background: "linear-gradient(135deg, #0f102b 0%, #191c48 100%)",
            color: "#ffffff",
          }}
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 grid lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-5 space-y-5">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold bg-indigo-500/20 border border-indigo-400/30 text-indigo-200">
                <ShieldCheck className="w-4 h-4 text-[#10b981]" /> Interactive Workspace Preview
              </div>
              <h2 className="font-archivo text-3xl sm:text-4xl font-extrabold leading-tight">
                Run every counter, prescription &amp; branch in sync.
              </h2>
              <p className="text-sm leading-relaxed text-indigo-100/80">
                Switch tabs on the live workspace card to preview atomic FEFO checkout, automatic expired-batch lockouts, and n8n + WhatsApp automation before launching your workspace.
              </p>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => launchDestination("dashboard")}
                  className="px-5 py-3 rounded-xl font-bold text-sm text-white transition"
                  style={{ backgroundColor: "#10b981" }}
                >
                  Open Live Dashboard →
                </button>
                <Link
                  to="/stores"
                  className="px-5 py-3 rounded-xl font-bold text-sm border border-white/25 hover:bg-white/10 transition inline-flex items-center gap-2"
                >
                  <Store className="w-4 h-4" /> Browse Pharmacies
                </Link>
              </div>
            </div>

            <div className="lg:col-span-7">
              <div
                className="rounded-2xl overflow-hidden border shadow-2xl"
                style={{ backgroundColor: "var(--surface)", color: "var(--ink)", borderColor: "rgba(255,255,255,0.14)" }}
              >
                <div
                  className="px-4 py-3 border-b flex items-center justify-between gap-2 flex-wrap"
                  style={{ backgroundColor: "var(--surface-2)", borderColor: "var(--line)" }}
                >
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#e11d48]" />
                    <span className="w-2.5 h-2.5 rounded-full bg-[#f59e0b]" />
                    <span className="w-2.5 h-2.5 rounded-full bg-[#10b981]" />
                    <span className="ml-1 text-xs font-bold" style={{ color: "var(--muted)" }}>
                      Central Health Pharmacy · Gulberg
                    </span>
                  </div>
                  <div className="inline-flex rounded-lg p-0.5 border" style={{ backgroundColor: "var(--surface)", borderColor: "var(--line)" }}>
                    {PREVIEW_TABS.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setPreviewTab(t.id)}
                        className="px-3 py-1 rounded-md text-[11px] font-bold transition"
                        style={{
                          backgroundColor: previewTab === t.id ? "var(--accent)" : "transparent",
                          color: previewTab === t.id ? "#ffffff" : "var(--muted)",
                        }}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="p-5 space-y-4">
                  {previewTab === "pos" && (
                    <>
                      <div className="grid grid-cols-3 gap-3">
                        <div className="p-3 rounded-xl border" style={{ backgroundColor: "var(--surface-2)", borderColor: "var(--line)" }}>
                          <div className="text-[11px] font-bold" style={{ color: "var(--muted)" }}>Shift Revenue</div>
                          <div className="font-archivo text-lg font-extrabold mt-1">PKR 74,200</div>
                          <div className="text-[11px] font-bold" style={{ color: "var(--ok)" }}>+16.4% avg</div>
                        </div>
                        <div className="p-3 rounded-xl border" style={{ backgroundColor: "var(--surface-2)", borderColor: "var(--line)" }}>
                          <div className="text-[11px] font-bold" style={{ color: "var(--muted)" }}>FEFO Picked</div>
                          <div className="font-archivo text-lg font-extrabold mt-1">100%</div>
                          <div className="text-[11px] font-bold" style={{ color: "var(--accent)" }}>Oldest First</div>
                        </div>
                        <div className="p-3 rounded-xl border" style={{ backgroundColor: "var(--mint-soft)", borderColor: "rgba(16,185,129,0.25)" }}>
                          <div className="text-[11px] font-bold" style={{ color: "var(--ok)" }}>Rx Reviewed</div>
                          <div className="font-archivo text-lg font-extrabold mt-1" style={{ color: "var(--ok)" }}>14 Done</div>
                          <div className="text-[11px] font-semibold" style={{ color: "var(--ok)" }}>2 waiting</div>
                        </div>
                      </div>
                      <div className="rounded-xl border p-3.5 space-y-2" style={{ borderColor: "var(--line)" }}>
                        <div className="flex justify-between items-center p-2.5 rounded-lg text-xs" style={{ backgroundColor: "var(--surface-2)" }}>
                          <span><strong>Augmentin 625mg</strong> · Batch AUG-25X · FEFO Locked</span>
                          <span className="font-bold" style={{ color: "var(--accent)" }}>PKR 360</span>
                        </div>
                        <div className="flex justify-between items-center p-2.5 rounded-lg text-xs" style={{ backgroundColor: "var(--surface-2)" }}>
                          <span><strong>Lantus SoloStar 100IU</strong> · Cold-Chain Verified</span>
                          <span className="font-bold" style={{ color: "var(--accent)" }}>PKR 1,790</span>
                        </div>
                      </div>
                    </>
                  )}

                  {previewTab === "expiry" && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between p-3 rounded-xl border" style={{ backgroundColor: "var(--danger-soft)", borderColor: "rgba(225,29,72,0.25)" }}>
                        <div className="flex items-center gap-2.5 text-xs">
                          <Lock className="w-4 h-4 shrink-0" style={{ color: "var(--danger)" }} />
                          <div>
                            <div className="font-bold" style={{ color: "var(--danger)" }}>Risek 40mg · Batch RIS-24OLD</div>
                            <div style={{ color: "var(--danger)" }}>Expired batch automatically blocked at POS checkout</div>
                          </div>
                        </div>
                        <span className="badge badge-tomato">LOCKED</span>
                      </div>
                      <div className="flex items-center justify-between p-3 rounded-xl border" style={{ backgroundColor: "var(--ok-soft)", borderColor: "rgba(16,185,129,0.25)" }}>
                        <div className="text-xs">
                          <div className="font-bold" style={{ color: "var(--ok)" }}>Glucophage 500mg · Batch GLU-26B</div>
                          <div style={{ color: "var(--ok)" }}>Safe shelf life · 92 packs available in Main Branch</div>
                        </div>
                        <span className="badge badge-sage">SAFE</span>
                      </div>
                    </div>
                  )}

                  {previewTab === "ai" && (
                    <div className="space-y-3">
                      <div className="p-3.5 rounded-xl border flex items-start gap-3 text-xs" style={{ backgroundColor: "var(--accent-soft)", borderColor: "rgba(79,70,229,0.25)" }}>
                        <Sparkles className="w-4 h-4 shrink-0 mt-0.5" style={{ color: "var(--accent)" }} />
                        <div>
                          <div className="font-bold" style={{ color: "var(--accent)" }}>AI Semantic Medicine Copilot</div>
                          <div className="mt-1" style={{ color: "var(--ink-2)" }}>
                            Natural-language search &amp; MongoDB telemetry assistant with human-approved n8n restock drafts.
                          </div>
                        </div>
                      </div>
                      <div className="p-3.5 rounded-xl border flex items-start gap-3 text-xs" style={{ backgroundColor: "var(--surface-2)", borderColor: "var(--line)" }}>
                        <MessageSquare className="w-4 h-4 shrink-0 mt-0.5" style={{ color: "var(--ok)" }} />
                        <div>
                          <div className="font-bold">WAHA WhatsApp + Chatwoot Live Inbox</div>
                          <div className="mt-1" style={{ color: "var(--muted)" }}>
                            Two-way WhatsApp alerts, order confirmations &amp; Rx review status updates via n8n workflows.
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 4: CAPABILITIES GRID (MIXING CLEAN SAAS FEATURES) */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 py-20">
          <div className="max-w-2xl mb-12 space-y-2.5">
            <span className="badge badge-butter">Complete MERN Suite</span>
            <h2 className="font-archivo text-3xl sm:text-4xl font-extrabold tracking-tight">
              Built for real pharmacy counters &amp; online patients.
            </h2>
            <p style={{ color: "var(--muted)" }}>
              Every sale, return, prescription, and supplier purchase is ACID-safe with MongoDB replica-set transactions.
            </p>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[
              { icon: ShoppingCart, title: "Atomic FEFO POS Terminal", desc: "Barcode scanning, split discounts with owner PIN guard, Hold/Resume queues, JazzCash/EasyPaisa, and 80mm printing.", to: "/features" },
              { icon: Clock, title: "Expiry & Recall Shield", desc: "90/30/7-day warning radar blocks expired batches from POS checkout while prioritizing earliest valid lots.", to: "/features" },
              { icon: FileCheck2, title: "Storefront & Rx Portal", desc: "Dedicated tenant storefronts (/store/:slug) with private server-side Rx uploads reviewed by pharmacists.", to: "/stores" },
              { icon: Bot, title: "AI Copilot & Restock", desc: "Semantic medicine finder, natural-language analytics Q&A, and approval-gated n8n restock drafts.", to: "/solutions" },
              { icon: MessageSquare, title: "Chatwoot & WAHA WhatsApp", desc: "Integrated support widget, WhatsApp dispatch alerts, and 5 ready-to-run n8n automation workflows.", to: "/solutions" },
              { icon: Building2, title: "8-Role Multi-Branch RBAC", desc: "Super Admin, Owner, Admin, Manager, Pharmacist, Cashier, Inventory Staff, and Customer roles.", to: "/register-pharmacy" },
            ].map((item) => (
              <Link
                key={item.title}
                to={item.to}
                className="panel-card flex flex-col justify-between gap-4 hover:border-[var(--accent)] transition-all group"
              >
                <div>
                  <div
                    className="w-11 h-11 rounded-xl flex items-center justify-center mb-4 transition-transform group-hover:scale-105"
                    style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent)" }}
                  >
                    <item.icon className="w-5 h-5" />
                  </div>
                  <h3 className="font-archivo text-lg font-bold">{item.title}</h3>
                  <p className="text-sm mt-2 leading-relaxed" style={{ color: "var(--muted)" }}>
                    {item.desc}
                  </p>
                </div>
                <span className="text-xs font-bold inline-flex items-center gap-1" style={{ color: "var(--accent)" }}>
                  Explore module <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </Link>
            ))}
          </div>
        </section>

        {/* SECTION 5: PRICING SECTION WITH MONTHLY / ANNUAL TOGGLE */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 pb-20">
          <div className="text-center max-w-2xl mx-auto mb-10 space-y-3">
            <span className="badge badge-butter">Transparent SaaS Pricing</span>
            <h2 className="font-archivo text-3xl sm:text-4xl font-extrabold tracking-tight">
              Plans tailored for single counters to hospital chains.
            </h2>
            <div className="inline-flex items-center p-1 rounded-xl border mt-2" style={{ backgroundColor: "var(--surface)", borderColor: "var(--line-strong)" }}>
              <button
                type="button"
                onClick={() => setAnnualBilling(false)}
                className="px-4 py-1.5 rounded-lg text-xs font-bold transition"
                style={{
                  backgroundColor: !annualBilling ? "var(--ink)" : "transparent",
                  color: !annualBilling ? "var(--bg)" : "var(--muted)",
                }}
              >
                Monthly
              </button>
              <button
                type="button"
                onClick={() => setAnnualBilling(true)}
                className="px-4 py-1.5 rounded-lg text-xs font-bold transition"
                style={{
                  backgroundColor: annualBilling ? "var(--accent)" : "transparent",
                  color: annualBilling ? "#ffffff" : "var(--muted)",
                }}
              >
                Annual (Save 20%)
              </button>
            </div>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-5">
            {PLANS.map((plan) => (
              <div
                key={plan.name}
                className="rounded-2xl p-6 border flex flex-col justify-between transition"
                style={
                  plan.featured
                    ? {
                        background: "linear-gradient(160deg, #0f102b 0%, #312e81 100%)",
                        color: "#ffffff",
                        borderColor: "#4f46e5",
                        boxShadow: "0 18px 40px -12px rgba(79, 70, 229, 0.45)",
                      }
                    : {
                        backgroundColor: "var(--surface)",
                        color: "var(--ink)",
                        borderColor: "var(--line)",
                        boxShadow: "var(--shadow)",
                      }
                }
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-archivo text-lg font-bold">{plan.name}</h3>
                    {plan.featured && (
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-[#10b981] text-[#0f102b]">
                        Popular
                      </span>
                    )}
                  </div>

                  <div className="mt-4">
                    <span className="font-archivo text-3xl font-extrabold">
                      {plan.monthly === 0
                        ? "Free"
                        : `PKR ${(annualBilling ? plan.annual : plan.monthly).toLocaleString()}`}
                    </span>
                    {plan.monthly > 0 && <span className="text-xs ml-1 opacity-75">/month</span>}
                  </div>

                  <div
                    className="mt-4 pt-4 border-t text-xs space-y-2"
                    style={{ borderColor: plan.featured ? "rgba(255,255,255,0.16)" : "var(--line)" }}
                  >
                    <div className="font-semibold opacity-90">{plan.branches} · {plan.users}</div>
                    <div className="opacity-75">{plan.skus}</div>
                    {plan.features.map((f) => (
                      <div key={f} className="flex items-center gap-2 pt-0.5">
                        <Check className="w-3.5 h-3.5 shrink-0 text-[#10b981]" />
                        <span>{f}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <Link
                  to="/register-pharmacy"
                  className="mt-6 w-full py-2.5 rounded-xl text-center text-xs font-bold transition block"
                  style={
                    plan.featured
                      ? { backgroundColor: "#4f46e5", color: "#ffffff" }
                      : { backgroundColor: "var(--surface-2)", color: "var(--ink)", border: "1px solid var(--line-strong)" }
                  }
                >
                  {plan.monthly === 0 ? "Start Free Workspace" : `Choose ${plan.name}`}
                </Link>
              </div>
            ))}
          </div>
        </section>

        {/* SECTION 6: FAQ ACCORDION */}
        <section className="max-w-3xl mx-auto px-4 sm:px-6 pb-20">
          <div className="text-center mb-8">
            <h2 className="font-archivo text-2xl sm:text-3xl font-extrabold">Frequently Asked Questions</h2>
          </div>
          <div className="space-y-3">
            {FAQS.map((item, idx) => (
              <div key={item.q} className="panel-card p-0 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setOpenFaq(openFaq === idx ? -1 : idx)}
                  className="w-full px-5 py-4 text-left flex items-center justify-between gap-4 font-bold text-sm"
                >
                  <span>{item.q}</span>
                  <ChevronDown
                    className={`w-4 h-4 shrink-0 transition-transform ${openFaq === idx ? "rotate-180" : ""}`}
                    style={{ color: "var(--accent)" }}
                  />
                </button>
                {openFaq === idx && (
                  <div className="px-5 pb-4 text-sm leading-relaxed" style={{ color: "var(--muted)" }}>
                    {item.a}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      </main>

      {/* CLEAN FOOTER */}
      <footer
        className="py-12"
        style={{
          backgroundColor: "#0f102b",
          color: "#f1f5ff",
          borderTop: "1px solid rgba(255,255,255,0.08)",
        }}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 md:grid-cols-4 gap-8 text-sm">
          <div className="space-y-3">
            <BrandLogo inverted />
            <p className="text-xs leading-relaxed" style={{ color: "#a5b4fc" }}>
              Multi-tenant MERN Pharmacy POS, atomic FEFO batch protection, customer storefront &amp; Rx portal, Chatwoot + WAHA WhatsApp support, and n8n AI automation.
            </p>
          </div>
          <div>
            <h4 className="font-bold uppercase text-xs tracking-wider mb-3" style={{ color: "#10b981" }}>Platform</h4>
            <ul className="space-y-2 text-xs" style={{ color: "#c7d0eb" }}>
              <li><Link to="/features" className="hover:text-white">POS &amp; FEFO Features</Link></li>
              <li><Link to="/solutions" className="hover:text-white">Pharmacy Solutions</Link></li>
              <li><Link to="/pricing" className="hover:text-white">SaaS Plans (PKR)</Link></li>
              <li><Link to="/register-pharmacy" className="hover:text-white">Register Pharmacy</Link></li>
            </ul>
          </div>
          <div>
            <h4 className="font-bold uppercase text-xs tracking-wider mb-3" style={{ color: "#a5b4fc" }}>Portals</h4>
            <ul className="space-y-2 text-xs" style={{ color: "#c7d0eb" }}>
              <li><Link to="/stores" className="hover:text-white">Browse Pharmacies</Link></li>
              <li><Link to="/store/central-health-pharmacy" className="hover:text-white">Central Health Storefront</Link></li>
              <li><Link to="/customer/login" className="hover:text-white">Customer Sign In</Link></li>
              <li><Link to="/login" className="hover:text-white">Pharmacy Staff / Super Admin</Link></li>
            </ul>
          </div>
          <div>
            <h4 className="font-bold uppercase text-xs tracking-wider mb-3" style={{ color: "#38bdf8" }}>Compliance</h4>
            <ul className="space-y-2 text-xs" style={{ color: "#c7d0eb" }}>
              <li><Link to="/about" className="hover:text-white">About Sehat Stock</Link></li>
              <li><Link to="/contact" className="hover:text-white">Contact &amp; Demo</Link></li>
              <li style={{ color: "#8b95bf" }}>Asia/Karachi (PKT) · PKR Ledger</li>
            </ul>
          </div>
        </div>
      </footer>
    </div>
  );
};

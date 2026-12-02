# Sehat Stock — Implementation Audit & MERN Migration Plan

> **Audit Date:** 2026-12-02  
> **Checkpoint Branch:** `feature/mern-complete-platform`  
> **Upstream Repository:** `https://github.com/riazaslam029/sehatStock`  
> **Supplied Google AI Studio Frontend:** `sehat_stock_pharmacy_pos_admin_saas.html` (root workspace)

---

## 1. Repository & Workspace Audit Summary

### 1.1 Existing Architecture (Pre-Migration)
- **Framework:** Next.js 14.2.18 (App Router) with Server Actions (`src/lib/actions/*`)
- **Database:** PostgreSQL via Drizzle ORM (`src/lib/db/schema.ts`), backed by embedded WASM PGlite (`@electric-sql/pglite`) or Neon Serverless (`@neondatabase/serverless`)
- **Auth:** JWT via `jose` stored in HTTP-only cookie (`sehatstock_session`), 2 roles only (`OWNER`, `STAFF`)
- **Styling:** Tailwind CSS + `src/styles/tokens.css` (clinical teal `#0d9488` / slate `#0f172a`)
- **AI Layer:** `@google/generative-ai` (`gemini-1.5-flash`) with deterministic fallback engines

### 1.2 Supplied Google AI Studio Frontend Audit
- **Location:** `sehat_stock_pharmacy_pos_admin_saas.html` (3,816 lines, single-file HTML/CSS/JS showcase + interactive SaaS workspace)
- **Visual & Motion System (Kolibrie Studio Editorial System):**
  - **Color Tokens:** Cream `#faf3e4`, Ink `#141110`, Tomato `#ef4a23`, Butter `#ffd46e`, Sky `#8fc6e8`, Pink `#f6a9c2`, Sage `#b9c48a`, Night `#141110`
  - **Typography:** Variable `Archivo` (`wght` 100..900, `wdth` 62..125), Variable `Playfair` (`opsz`, `wdth`, `wght`), `Yellowtail` (script logo & stamps), `Titan One` (floor card stickers)
  - **Motion & Interactions:** GSAP 3.13.0 (`ScrollTrigger`, `SplitText`, `DrawSVGPlugin`, `InertiaPlugin`) + `Lenis` 1.3.17 smooth scroll:
    - SVG Load Wipe transition (`#loadWipe`)
    - Custom Butter Cursor Marquee (`#cursorMarquee`)
    - Floating fixed top navigation with hand-drawn SVG underline hover (`[data-draw-line]`)
    - Hero (`100vh`) with golden-hour ambient leaf-sway SVG, interactive 8-slot cursor-following card, variable font-weight hover (`[data-font-weight-hover]`), and scrolling medical icon marquee
    - Pinned 3D Module Stack (`#modules`) with 5 interactive cards (`Fast POS Billing`, `Batch & Expiry`, `Supplier Ledger`, `Branch Admin`, `Patient Rx Logs`) and rotating tomato badge
    - Dark-theme Parallax Floor Showcase (`#floor`) with 12 draggable/momentum-hover cards & Sehat Stock oval stamp
  - **Interactive SaaS Workspace (`#app-workspace`):**
    - Mode A: Cashier POS (catalog grid, category pills, barcode/salt search, live bill cart, patient info, Rx toggle, Cash/Card/JazzCash, discount %, cash tendered/change due, 80mm thermal receipt modal)
    - Mode B: Admin SaaS Dashboard (Overview KPIs + 7-day bar chart + recent invoices, Inventory & Batches with expiry badges & add-medicine modal, Suppliers & POs, Branches & Staff, Sales & Rx Ledger)
- **Migration Approach:** Extract the entire visual system, tokens, fonts, GSAP/Lenis showcase, and interactive POS/Admin workspace into a genuine React 18 + Vite + TypeScript + React Router + Tailwind CSS + Lucide React + Recharts + Framer Motion application inside `client/`, preserving 100% of the visual design, typography, colors, animations, and responsive behavior while connecting every screen to real Express/MongoDB APIs and extending it with Public Pages, Pharmacy Storefronts, Customer Portal, Platform Super Admin, AI Tools, and Chatwoot/WAHA/n8n workflows.

---

## 2. Feature Audit Matrix (Code vs. Documentation)

| Module / Feature | Status in Upstream Repo | Notes & Gaps Found During Audit |
| :--- | :--- | :--- |
| **Authentication & Session** | Working (Next.js) | Only 2 roles (`OWNER`, `STAFF`). No `bcrypt` password verification on quick demo (expected), `DEMO_GUIDE.md` mentions `cashier@sehatstock.pk` / `staff123` while `seed.ts` seeds `staff@sehatstock.pk` / `demo1234`. No multi-tenancy, no customer auth, no Super Admin, no password reset. |
| **POS Terminal & Checkout** | Partially Working | FEFO sorting exists in `getPosMedicines`, discount > 3% owner-password guard exists, atomic-style sequential inserts (no `db.transaction` wrapper actually used in `pos.ts`!). **Gap:** Expired batches (`expiryDate <= now`) are NOT explicitly filtered out in `getPosMedicines` or `processSaleTransaction`. |
| **Medicines & Categories** | Working (Single-tenant) | CRUD + search + category filter + reorder level. Missing `tenantId`, `requiresPrescription` flag, SKU, and branch scoping. |
| **Inventory & Batches (FEFO)** | Working (Single-tenant) | Batch listing sorted by `expiryDate ASC`, expiry status (`EXPIRED`, `NEAR_EXPIRY`, `HEALTHY`), manual stock adjustment with `stockMovements` audit trail. Missing `manufacturingDate`, `branchId`, `tenantId`. |
| **Suppliers & Purchases** | Working (Single-tenant) | Supplier registry + inward purchase creation creating batches & `PURCHASE` stock movements. Missing supplier payment history, outstanding balance, tax field, pending vs received PO lifecycle (`receivePurchase`). |
| **Traceable Returns** | Working | Invoice lookup (`INV-2026-080` seeded), validates `returnableQuantity`, creates `returns` + `returnItems`, restores `medicineBatches.quantity`, writes `RETURN` stock movement, updates `sales.status`. Missing `tenantId` & MongoDB transaction wrapping. |
| **Invoices & Reports** | Working (Single-tenant) | Invoice list + thermal receipt + Recharts analytics + CSV export. Needs multi-tenant + branch filtering. |
| **AI Semantic Search** | Working | Dual-mode: Gemini 1.5 Flash + deterministic Clinical Ontology Engine. **Healthcare Safety Gap:** Needs explicit non-diagnostic / pharmacist-consultation disclaimer when symptoms are searched, and must never prescribe Rx medicines. |
| **AI Operational Chatbot** | Working | 6 controlled DB tools (`getLowStockMedicines`, `getExpiringBatches`, `getSalesReport`, `getTopSellingMedicines`, `getInventoryValuation`, `lookupMedicineDetails`) + collapsible execution trace. Needs MongoDB/Mongoose porting + `tenantId` scoping + pending purchases tool. |
| **AI Restock Automation** | Working | State machine (`DETECTED` → `ANALYZING` → `DRAFT_CREATED` → `PENDING_APPROVAL` → `APPROVED`/`REJECTED`), 30-day velocity calculation, Owner-only approval guard creating real POs. Needs n8n webhook integration & branch/tenant scoping. |
| **Multi-Tenant SaaS & Branches** | **Missing** | No `Tenant`, `Pharmacy`, `Branch`, `Subscription`, `SubscriptionPlan` models or tenant isolation middleware. |
| **8-Role RBAC** | **Missing** | Only `OWNER` and `STAFF`. Needs: `PLATFORM_SUPER_ADMIN`, `PHARMACY_OWNER`, `PHARMACY_ADMIN`, `PHARMACY_MANAGER`, `PHARMACIST`, `CASHIER`, `INVENTORY_STAFF`, `CUSTOMER`. |
| **Public Website & Storefronts** | **Missing** | No public marketing routes (`/about`, `/features`, `/pricing`, `/contact`, `/register-pharmacy`) or public pharmacy storefronts (`/store/:slug`). |
| **Customer Portal & Orders** | **Missing** | No customer registration/login, cart/checkout, Rx upload & pharmacist verification workflow, order status tracking, addresses, or customer dashboard. |
| **Platform Super Admin** | **Missing** | No cross-tenant SaaS management dashboard, subscription plans, tenant suspend/activate, MRR, or platform audit logs. |
| **Chatwoot Integration** | **Missing** | No website chat widget integration, no contact/conversation mapping, no webhook signature/dedup handler, no medical escalation rules. |
| **WAHA WhatsApp Integration** | **Missing** | No WAHA adapter, Chatwoot bridge config, delivery logging, or Meta Cloud API adapter abstraction. |
| **n8n Workflows** | **Missing** | No importable workflow JSONs (`integrations/n8n/workflows/`), no signed webhook verification, no workflow event dispatchers. |

---

## 3. Architectural Limitations & Migration Plan

### 3.1 Current Limitations
1. **Not MERN:** Coupled to Next.js App Router Server Actions and PostgreSQL/Drizzle.
2. **Single-Tenant:** Queries have no `tenantId` or `branchId` boundaries.
3. **No Real DB Transactions in Checkout/Returns:** Sequential inserts without rollback if a mid-flight step fails.
4. **No External Customer / Support / Messaging Surface:** Strictly an internal counter prototype.

### 3.2 Target MERN Architecture
- **Frontend (`client/`):** React 18 + TypeScript + Vite + React Router v6 + Tailwind CSS + GSAP/Lenis (preserved from `sehat_stock_pharmacy_pos_admin_saas.html`) + Lucide React + Recharts + Framer Motion.
- **Backend (`server/`):** Node.js + Express.js + TypeScript + Mongoose (MongoDB) + Zod validation + JWT (HTTP-only cookies + Bearer support) + bcryptjs + helmet + express-rate-limit + multer (private prescription uploads).
- **Database:** MongoDB Replica Set (`MONGODB_URI` for Atlas/Docker, with automatic `mongodb-memory-server` `MongoMemoryReplSet` fallback for zero-setup local evaluation so ACID transactions work out of the box even when local `mongod` is absent).
- **Legacy Preservation:** Existing Next.js source (`src/`, `next.config.mjs`, etc.) will remain untouched until the MERN backend and frontend pass all unit, integration, business logic, and build verification tests, after which PostgreSQL/Drizzle/Next.js runtime files will be cleanly retired and migration scripts preserved in `scripts/migration/`.

---

## 4. Integration Plan
1. **Chatwoot (`server/src/integrations/chatwoot/`):** REST client for contacts/conversations/messages + HMAC webhook receiver (`/api/integrations/chatwoot/webhook`) with `IntegrationEvent` idempotency + frontend `ChatwootWidget` loader (using website token only, never exposing API access token).
2. **WAHA (`server/src/integrations/waha/`):** Adapter interface (`WhatsAppProvider`) with `WahaProvider` + `MetaCloudProvider` stub, session status monitoring, message delivery logs, and official WAHA → Chatwoot bridge configuration in `integrations/docker-compose.yml`.
3. **n8n (`integrations/n8n/workflows/`):** 5 real, importable workflow JSON exports (Order Notifications, Stock & Expiry Monitoring, Daily Pharmacy Summary, AI Customer Support + Medical Escalation, Restock Approval) wired to signed Express webhook/API endpoints (`/api/integrations/n8n/*`).

# Sehat Stock — Multi-Tenant MERN Pharmacy POS, Customer Portal & Omnichannel SaaS

**Sehat Stock** is a production-structured, multi-tenant **MERN** (MongoDB, Express.js, React 18, Node.js + TypeScript) Pharmacy Management SaaS platform built for Pakistani retail & multi-branch pharmacies (`PKR` currency, `Asia/Karachi` PKT timezone). It unifies an **atomic FEFO counter POS**, **public pharmacy storefronts & private prescription verification**, **controlled clinical AI copilots**, and **free-tier Chatwoot + WAHA WhatsApp + n8n automation**.

---

## Core Architecture

```mermaid
flowchart LR
  C["Patient / Storefront (/store/:slug & /portal)"] -->|HTTPS + JWT| API["Express.js REST API (server/)"]
  S["Pharmacy Staff & Super Admin (/app/* & /super-admin)"] -->|HTTPS + RBAC| API
  API <-->|ACID Transactions + tenantId Isolation| DB["MongoDB Atlas / Replica Set"]
  C <-->|Website Live Chat Widget| CW["Chatwoot (Inbox & Escalation)"]
  WA["Customer WhatsApp"] <-->|QR / Session| WAHA["WAHA (WhatsApp HTTP API)"]
  WAHA <-->|Chatwoot App| CW
  CW <-->|Webhooks + HMAC| API
  API -->|Order / Restock Events| N8N["n8n Workflows (workflows/)"]
  CW -->|Support Triage Webhook| N8N
  N8N -->|Read-only Safe Tools| API
  N8N -->|Alerts| WAHA
```

---

## Key Modules & Implemented Features

### 1. Hybrid Design System (`Obsidian Indigo & Bio-Mint`)
- **3 Accessibility & Display Themes:** `Light` (Pearl Paper), `Dark` (Midnight Obsidian), and `Contrast` (High-Contrast clinical mode) toggled across the entire app ([ThemeContext.tsx](client/src/context/ThemeContext.tsx)).
- **Interactive Landing & Workbench ([HomePage.tsx](client/src/pages/public/HomePage.tsx)):** Subtle clinical grid hero with animated DrawSVG pill nav, **Interactive Core Modules Workbench** (`01–05`), live workspace preview tabs, Monthly/Annual PKR pricing cards, and FAQ accordion.
- **Staff Productivity Tools ([PharmacyWorkspaceLayout.tsx](client/src/pages/app/PharmacyWorkspaceLayout.tsx)):** Collapsible Indigo-Obsidian sidebar, **`Ctrl+K` Quick Command Launcher**, live notification bell popover, and real-time **Orders / Rx Waiting** badge sync.

### 2. Multi-Tenant SaaS & 8-Role RBAC
Every pharmacy business operates under an isolated `tenantId` resolved strictly from verified JWT sessions on the Express backend — never from client payloads.

| Role | Access Scope | Default Landing Route |
| :--- | :--- | :--- |
| `PLATFORM_SUPER_ADMIN` | Cross-tenant overview, pharmacy activation/suspension, SaaS plans & audit logs | `/super-admin` |
| `PHARMACY_OWNER` | Full pharmacy operations, analytics, POS discount overrides, Purchase Order approvals, staff & settings | `/app/pos` |
| `PHARMACY_ADMIN` | Multi-module management, staff, orders, prescriptions, inventory & reports | `/app/pos` |
| `PHARMACY_MANAGER` | Branch operations, POS, inventory, purchases, suppliers, customers & reports | `/app/pos` |
| `PHARMACIST` | Prescription verification queue, inline Rx file viewer, FEFO order confirmation, POS & inventory | `/app/orders` |
| `CASHIER` | Counter POS billing, sales invoices, traceable returns & customers | `/app/pos` |
| `INVENTORY_STAFF` | Medicine formulary, FEFO batch tracking, stock adjustments, suppliers & purchases | `/app/inventory` |
| `CUSTOMER` | Storefront ordering, private prescription uploads, portal tracking & support threads | `/portal` |

### 3. Atomic FEFO Counter POS & Inventory
- **Automatic FEFO Allocation ([posService.ts](server/src/services/posService.ts)):** Deducts from the earliest valid non-expired batch inside MongoDB ACID transactions (`runInTransaction`).
- **Expired Batch Guard:** Blocks expired batches from POS checkout and customer ordering.
- **Counter Speed Features ([PosTerminalPage.tsx](client/src/pages/app/PosTerminalPage.tsx)):** Barcode `Enter`-to-add, `localStorage`-persisted **Hold / Resume Bills**, quick discount presets (`0%`, `2%`, `3%`, `5%`), Owner password override for discounts exceeding staff limits, JazzCash / EasyPaisa / Card / Cash payments, and **80mm printable thermal receipts**.
- **Full Ledger ([SalesReturnsPurchasesSuppliersPages.tsx](client/src/pages/app/SalesReturnsPurchasesSuppliersPages.tsx)):** Supplier registration & payment balances, multi-item Purchase Orders & stock receiving (GRN), and traceable batch-restoring Customer Returns.

### 4. Customer Storefronts (`/store/:slug`), Portal (`/portal`) & Pharmacist Rx Confirmation
- **Per-Tenant Storefronts ([StorefrontPages.tsx](client/src/pages/storefront/StorefrontPages.tsx)):** Live branch stock lookup, category & search filters, `localStorage` persisted cart across login redirects, saved delivery address auto-fill, and COD / Pay at Pharmacy / Manual Transfer demo checkout.
- **Private Prescription Storage & Inline Verification ([OrdersAndPrescriptionsPages.tsx](client/src/pages/app/OrdersAndPrescriptionsPages.tsx)):**
  - Prescription uploads are stored privately outside public static routes and streamed only to the owning customer or authorized tenant pharmacist (`/api/orders/prescriptions/:id/file`).
  - Inside **Online Orders** (`/app/orders`) & **Prescriptions** (`/app/prescriptions`), pharmacists inspect the file in an authenticated inline viewer modal and click **`Approve Rx & Confirm Order (FEFO)`** (`POST /api/orders/orders/:id/pharmacist-confirm`) to approve the prescription, deduct FEFO batches, create the invoice, and notify the customer in one atomic step.

### 5. Controlled AI Suite & Omnichannel Integrations
- **AI Semantic Formulary Search (`/app/ai-search`):** Ranks active inventory by clinical indication/generic salt with safety notices (never issues automated prescriptions).
- **AI Operational Copilot (`/app/ai-assistant`):** Executes approved read-only MongoDB aggregations (low stock, 30-day expiring lots, daily sales, valuations, pending POs) — LLM never runs raw DB queries.
- **AI Restock Automation (`/app/automation`):** Scans 30-day velocity against reorder thresholds and generates draft Purchase Orders requiring **Owner approval**.
- **Omnichannel Setup & Diagnostics (`/app/integrations`):** Live **Test All Connections** diagnostic panel probing MongoDB, Chatwoot, WAHA, n8n, and Gemini API alongside copyable webhook URLs.

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 18, TypeScript, Vite 6, React Router v6, Tailwind CSS, Lucide Icons, Recharts, GSAP, Lenis |
| **Backend** | Node.js, Express.js, TypeScript, Mongoose, Zod Validation, JWT + HTTP-only Cookies, Multer, Bcrypt |
| **Database** | MongoDB Atlas (M0 Free Tier) or Local MongoDB 7.0 Replica Set (`rs0`) for ACID transactions |
| **Support & Automation** | Chatwoot, WAHA (`devlikeapro/waha`), Redis 7, Postgres (`pgvector`), n8n (5 JSON workflows), Gemini AI |
| **Testing** | Vitest, Supertest, `mongodb-memory-server` (`MongoMemoryReplSet`) |

---

## Quick Start (Evaluator / Docker Compose — Recommended)

Runs the full stack (`web`, `api`, `mongo` replica set `rs0`, `redis`, `chatwoot-postgres`, `chatwoot`, `chatwoot-worker`, `waha`, `n8n`) over an isolated Docker bridge network (`sehatstock_net`).

### Prerequisites
- Docker Engine + Docker Compose v2 (on Windows, use Docker Engine inside WSL2 Ubuntu or Linux; on macOS/Linux, standard Docker/OrbStack/Colima works)
- `openssl` (for generating secrets)

### Steps
```bash
# 1. Clone the repository
git clone https://github.com/riazaslam029/sehat-stock.git
cd sehat-stock

# 2. Create .env from template
cp .env.example .env
```

Generate a unique secret for each required entry in `.env` using:
```bash
openssl rand -hex 32
```
Fill in all 10 generated keys (`JWT_SECRET`, `MONGO_PASSWORD`, `MONGO_REPLICA_KEY`, `CHATWOOT_PG_PASSWORD`, `CHATWOOT_SECRET_KEY_BASE`, `WAHA_API_KEY`, `N8N_ENCRYPTION_KEY`, `N8N_WEBHOOK_SECRET`, `WAHA_WEBHOOK_SECRET`, `CHATWOOT_WEBHOOK_SECRET`). Leave the external/post-setup integration keys blank unless you are connecting Chatwoot/Gemini/Meta.

```bash
# 3. Start the entire stack
docker compose up -d

# 4. Watch startup logs until api shows it is listening on port 5000
docker compose logs -f api
```

On first boot against an empty MongoDB database, the API automatically runs `ensureDefaultSeed()`—creating the demo pharmacies, staff accounts, customer account, medicines, FEFO batches, and sample prescription order with no extra seed command required.

### Service URLs
| Service | URL | Notes |
| :--- | :--- | :--- |
| **Web App (Frontend)** | `http://localhost:5173` | React + Vite portal, storefronts, POS & Super Admin |
| **Express API** | `http://localhost:5000` | REST backend (`/api/*`) |
| **Chatwoot** | `http://localhost:3001` | Support inbox dashboard (`chatwoot` web + `chatwoot-worker`) |
| **WAHA Dashboard** | `http://localhost:3002` | WhatsApp gateway (user `admin`, password = `WAHA_API_KEY`) |
| **n8n Workflows** | `http://localhost:5678` | Automation editor (mounts `integrations/n8n/workflows` read-only) |
| **MongoDB / Redis** | `localhost:27017` / `localhost:6379` | Replica set `rs0` (user `sehatstock_mongo`) & Redis |

To stop containers (`-v` also resets database volumes):
```bash
docker compose down
```

---

## Alternative: Local Host Dev (Without Docker)

If you only want to evaluate the MERN application without Chatwoot/WAHA/n8n containers:

```bash
npm run install:all
cp .env.example .env   # set at least JWT_SECRET; leave DB blank for in-memory MongoMemoryReplSet
npm run seed
npm run dev
```

> Leaving `MONGODB_URI` unset with `USE_IN_MEMORY_MONGO=true` boots an in-memory MongoDB Replica Set (`MongoMemoryReplSet`) with full ACID transaction support.

---

## Demo Credentials (`Central Health Pharmacy`)

1-Click preset buttons are available on **`/login`** and **`/customer/login`**.

| Role | Email | Password | Target Route |
| :--- | :--- | :--- | :--- |
| **Platform Super Admin** | `superadmin@sehatstock.pk` | `admin123` | `/super-admin` |
| **Pharmacy Owner** | `owner@sehatstock.pk` | `admin123` | `/app/pos` |
| **Pharmacist** | `pharmacist@sehatstock.pk` | `demo1234` | `/app/orders` |
| **Branch Manager** | `manager@sehatstock.pk` | `demo1234` | `/app/pos` |
| **Counter Cashier** | `cashier@sehatstock.pk` | `staff123` | `/app/pos` |
| **Inventory Staff** | `inventory@sehatstock.pk` | `demo1234` | `/app/inventory` |
| **Customer** | `customer@sehatstock.pk` | `demo1234` | `/portal` |

*Secondary isolation tenant (`Al-Shifa Care Pharmacy`): `owner@alshifa.pk` / `demo1234` (`/store/al-shifa-pharmacy`).*

---

## Configuring Integrations (Chatwoot + WAHA + n8n + Gemini)

Every integration is pre-wired in `compose.yaml` over `sehatstock_net` and optional for core POS/portal testing. Detailed guides live in [`docs/CHATWOOT_SETUP.md`](docs/CHATWOOT_SETUP.md), [`docs/WAHA_SETUP.md`](docs/WAHA_SETUP.md), and [`docs/N8N_SETUP.md`](docs/N8N_SETUP.md).

1. **Chatwoot (`http://localhost:3001`):**
   - Complete onboarding and create a **Website Inbox** (`Settings -> Inboxes`).
   - Add Webhook (`Settings -> Integrations -> Webhooks`): `http://api:5000/api/integrations/chatwoot/webhook`.
   - Copy Website Token (`CHATWOOT_WEBSITE_TOKEN`), HMAC Token (`CHATWOOT_HMAC_TOKEN`), and User Profile API Token (`CHATWOOT_API_ACCESS_TOKEN`) into `.env`.
2. **WAHA WhatsApp (`http://localhost:3002`):**
   - Sign in (`admin` / your `WAHA_API_KEY`), start session `default`, and scan the QR code under WhatsApp **Linked Devices**.
   - WAHA is pre-configured with `WAHA_CHATWOOT_URL=http://chatwoot:3000` and webhook target `http://api:5000/api/integrations/waha/webhook`.
3. **n8n Workflows (`http://localhost:5678`):**
   - Import the 5 JSON files mounted inside the container at `/home/node/workflows` (from `integrations/n8n/workflows/`):
     - `workflow-a-order-notifications.json`
     - `workflow-b-stock-expiry-monitoring.json`
     - `workflow-c-daily-pharmacy-summary.json`
     - `workflow-d-ai-customer-support.json`
     - `workflow-e-restock-approval.json`
   - Configure Header Auth using `N8N_WEBHOOK_SECRET` and activate the workflows.
4. **(Optional) Google Gemini AI:** Set `GEMINI_API_KEY` from [Google AI Studio](https://aistudio.google.com/) in `.env`.
5. Recreate `api` to pick up new `.env` tokens (`docker compose up -d api`), open **`/app/integrations`**, and click **`Test All Connections`**.

---

## Production Deployment Considerations

The root `compose.yaml` is intentionally tuned for **portable local evaluation** (live bind mounts `./server` and `./client`, `tsx watch`, Vite dev server, published DB ports). Before deploying to production, apply these separate hardening steps:

- **Built Production Images (No Bind Mounts / Dev Servers):** Build multi-stage Dockerfiles compiling `server` (`npm run build` -> `node dist/index.js`, `NODE_ENV=production`) and serving static `client/dist/` assets via Nginx/Caddy or CDN instead of running Vite dev server.
- **HTTPS & Reverse Proxy:** Terminate TLS (`https://`) at Nginx, Caddy, or Traefik for the app, API, Chatwoot, and n8n webhooks; update `CLIENT_URL`, `FRONTEND_URL`, and `WEBHOOK_URL` to public HTTPS domains.
- **Database & Network Isolation:** Remove published host ports for `mongo` (`27017`) and `redis` (`6379`) so databases are unreachable outside the private network, enable Redis `--requirepass`, and use MongoDB Atlas or a multi-node replica set with automated backups.
- **Secrets & Storage:** Use container orchestrator secrets / cloud secret manager instead of `.env` files on disk, and back `UPLOAD_DIR` (prescription uploads) and `chatwoot_storage` with durable encrypted object storage (S3/R2) or backed-up volumes.
- **WhatsApp Channel:** Switch `WHATSAPP_PROVIDER=meta` (`META_WA_TOKEN`, `META_WA_PHONE_ID`) instead of WAHA `WEBJS` for commercial reliability.

---

## Project Structure

```text
sehatstock/
├── client/                              # React 18 + Vite + TypeScript frontend
│   └── src/
│       ├── components/                  # PublicLayout, BrandLogo, ToastProvider, ChatwootWidget
│       ├── context/                     # AuthContext, ThemeContext (Light / Dark / Contrast)
│       ├── pages/
│       │   ├── app/                     # Dashboard, POS, Medicines, Inventory, Orders, Rx, AI, Integrations
│       │   ├── portal/                  # Customer Portal (/portal)
│       │   ├── public/                  # HomePage, AuthPages, Features, Solutions, Pricing, About, Contact
│       │   ├── storefront/              # Storefront Directory & Pharmacy Storefront (/store/:slug)
│       │   └── superadmin/              # SaaS Platform Super Admin (/super-admin)
│       ├── services/                    # Typed API fetch client
│       └── styles/                      # Obsidian Indigo + Bio-Mint design tokens & CSS
├── server/                              # Express.js + TypeScript + Mongoose backend
│   └── src/
│       ├── config/                      # Env loader & MongoDB Replica Set connection
│       ├── integrations/                # Chatwoot, WAHA/Meta WhatsApp & n8n webhook services
│       ├── jobs/                        # Idempotent Pakistani pharmacy & sample Rx seeder
│       ├── middleware/                  # JWT/cookie auth, RBAC, Multer Rx upload, Zod errors
│       ├── models/                      # 29 Mongoose schemas across SaaS, POS, Orders, Rx & Integrations
│       ├── routes/                      # 15 REST API route groups (/api/*)
│       ├── services/                    # FEFO POS checkout, controlled AI tools & audit trail
│       └── __tests__/                   # Vitest + Supertest business logic & isolation suite
├── compose.yaml                         # Full-stack Compose setup (web, api, mongo rs0, redis, chatwoot, waha, n8n)
├── integrations/                        # 5 importable n8n workflow JSONs & standalone integration setup
├── scripts/migration/                   # Legacy Postgres/Drizzle to MongoDB migration utility
└── docs/                                # Architecture, API, Schema, Chatwoot, WAHA, n8n, Demo & Audit docs
```

---

## Root Scripts & Verification

- `npm run compose:up` / `npm run compose:down` — Start/stop the full-stack Docker Compose environment (`compose.yaml`)
- `npm run dev` — Run Express API (`5000`) & Vite client (`5173`) concurrently on host
- `npm run build` — Compile backend (`tsc`) and production Vite frontend (`tsc --noEmit && vite build`)
- `npm run typecheck` — Run strict TypeScript checks across `server` and `client`
- `npm test` — Execute Vitest + Supertest integration tests (`MongoMemoryReplSet`) covering FEFO batch deduction, expired batch rejection, ACID transaction rollback, discount authorization overrides, cross-tenant isolation, Rx-only order blocks, return stock restoration, webhook idempotency, and Super Admin restrictions
- `npm run seed` — Seed MongoDB with sample tenants, branches, medicines, batches, and demo Rx order
- `npm run integrations:up` / `npm run integrations:down` — Manage Docker Chatwoot, WAHA, Redis & n8n containers

---

## Documentation Index

- [`docs/API_DOCUMENTATION.md`](docs/API_DOCUMENTATION.md) — REST endpoints and request/response schemas
- [`docs/DATABASE_SCHEMA.md`](docs/DATABASE_SCHEMA.md) — MongoDB collections and compound tenant indexes
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — System & multi-tenant architecture overview
- [`docs/CHATWOOT_SETUP.md`](docs/CHATWOOT_SETUP.md) — Chatwoot inbox, HMAC & webhook configuration
- [`docs/WAHA_SETUP.md`](docs/WAHA_SETUP.md) — WAHA QR gateway & Meta Cloud API adapter setup
- [`docs/N8N_SETUP.md`](docs/N8N_SETUP.md) — Importing and testing n8n automation workflows
- [`docs/DEMO_GUIDE.md`](docs/DEMO_GUIDE.md) — End-to-end 10-scenario teacher walkthrough
- [`docs/TESTING_REPORT.md`](docs/TESTING_REPORT.md) — Verification matrix and business rule coverage

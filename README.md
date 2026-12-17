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

## How to Install & Use on Another System (Teacher / Evaluator Guide)

Runs the entire stack (`web`, `api`, `mongo` replica set `rs0`, `redis`, `chatwoot-postgres`, `chatwoot`, `chatwoot-worker`, `waha`, `n8n`) inside an isolated Docker bridge network (`sehatstock_net`).

### 1. System Prerequisites
- **Docker Engine + Docker Compose v2**
  - **Windows 10/11:** Install WSL2 Ubuntu (`wsl --install -d Ubuntu`) and install Docker inside Ubuntu (`sudo apt update && sudo apt install -y docker.io docker-compose-v2 && sudo systemctl enable --now docker && sudo usermod -aG docker $USER`), or use Docker Engine / Podman / Docker Desktop.
  - **macOS / Linux:** Standard Docker Engine, Docker Desktop, OrbStack, or Colima.
- **Git** (`git`) and **OpenSSL** (`openssl`, only needed if generating a fresh `.env` instead of using the provided `.env`).

---

### 2. Installation Steps on the Evaluator's Machine

```bash
# Step 1: Clone the repository
git clone https://github.com/riazaslam029/sehat-stock.git
cd sehat-stock
```

**Step 2: Add `.env` in the project root (`sehat-stock/.env`)**
- **Option A — Using the `.env` file sent by email:** Copy the received `.env` file directly into the cloned `sehat-stock/` root folder (next to `compose.yaml`).
- **Option B — Generating a fresh `.env` from template:**
  ```bash
  cp .env.example .env
  for k in JWT_SECRET MONGO_PASSWORD MONGO_REPLICA_KEY CHATWOOT_PG_PASSWORD CHATWOOT_SECRET_KEY_BASE WAHA_API_KEY N8N_ENCRYPTION_KEY N8N_WEBHOOK_SECRET WAHA_WEBHOOK_SECRET CHATWOOT_WEBHOOK_SECRET; do
    v=$(openssl rand -hex 32)
    awk -v k="$k" -v v="$v" 'BEGIN{FS=OFS="="} $1==k{$2=v}1' .env > .env.tmp && mv .env.tmp .env
  done
  ```

```bash
# Step 3: Start all 10 containers
docker compose up -d

# Step 4: Wait until Express API logs show seeding & port 5000 ready (Ctrl+C to exit logs)
docker compose logs -f api
```

> **Windows WSL2 Tip:** Keep an **Ubuntu** terminal window open (minimized in the taskbar) while evaluating in Chrome so Windows does not suspend idle WSL2 containers.
>
> **Important Note on Fresh Machines:** `ensureDefaultSeed()` runs **automatically** on first startup against MongoDB (`mongo_data`), so all 2 demo pharmacies, 7 user accounts, medicines, FEFO batches, sales history, and sample Rx order work immediately with **zero extra commands**. However, Chatwoot (`chatwoot_pg`), WAHA (`waha_sessions`), and n8n (`n8n_data`) store their own state in machine-local Docker volumes—follow **Section 5** below if you also want to test live Chatwoot chat, WhatsApp QR delivery, and automated n8n replies on a new PC.

---

### 3. Service URLs
| Service | URL | Notes |
| :--- | :--- | :--- |
| **Web App (Frontend)** | `http://localhost:5173` | React + Vite portal, storefronts, POS & Super Admin |
| **Express API** | `http://localhost:5000` | REST backend (`/api/health` -> `200`) |
| **Chatwoot** | `http://localhost:3001` | Support inbox dashboard (`chatwoot` web + `chatwoot-worker`) |
| **WAHA Dashboard** | `http://localhost:3002/dashboard` | WhatsApp gateway (user `admin`, password = `WAHA_API_KEY` in `.env`) |
| **n8n Workflows** | `http://localhost:5678` | Automation editor (workflow files in `integrations/n8n/workflows/`) |

*Databases (`mongo`, `redis`, and `chatwoot-postgres`) expose no host ports and communicate strictly inside `sehatstock_net`.*

To stop containers (`-v` also resets all local database volumes):
```bash
docker compose down
```

---

### 4. Step-by-Step Feature Walkthrough (How to Use & Grade Every Module)

1. **Public SaaS Site & Pharmacy Storefront**
   - Open `http://localhost:5173/` and check **Features**, **Solutions**, **Pricing**, **About**, and **Contact**.
   - Click **Pharmacy Storefronts** (`/stores`) -> open **Central Health Pharmacy** (`http://localhost:5173/store/central-health-pharmacy`). Search medicines (e.g. `Panadol`, `Brufen`, `Augmentin`) and filter categories.
2. **Customer Portal, Rx Upload & Live Checkout**
   - Open `http://localhost:5173/customer/login` -> click **Demo Customer** (`customer@sehatstock.pk` / `demo1234`) -> lands on `/portal` (active orders, saved addresses, uploaded prescriptions, support tickets).
   - Add an OTC item from `/store/central-health-pharmacy` -> proceed to Checkout -> place a **Cash on Delivery** order -> verify it appears immediately in `/portal`. *(Rx-only medicines require uploading a prescription file and stay blocked until a pharmacist approves it.)*
3. **Pharmacist Online Order & Prescription Verification**
   - Sign in at `http://localhost:5173/login` -> click **Pharmacist** (`pharmacist@sehatstock.pk` / `demo1234`) -> opens `/app/orders`.
   - Click **Inspect Rx File** to view the private prescription inside the inline modal, then click **`Approve Rx & Confirm Order (FEFO)`** to approve the Rx, deduct earliest non-expired FEFO batches atomically, generate the invoice, and trigger an n8n order update.
4. **Counter POS Terminal & Inventory (`owner@sehatstock.pk` / `cashier@sehatstock.pk`)**
   - Open `/app/pos`: scan/search a medicine (`Disprin`, `Panadol`), test discount presets (`2%` allowed vs `15%` requiring Owner password override), complete a sale, and open the **80mm thermal receipt**.
   - Inspect `/app/inventory` (FEFO batch codes & 30-day expiry alerts), `/app/purchases` (GRN receiving), `/app/suppliers`, and `/app/returns` (traceable invoice lookup & batch stock restoration).
5. **AI Assistant, Semantic Search & Owner Restock Approval**
   - `/app/ai-assistant`: ask `"Which medicines are low on stock?"` -> executes read-only MongoDB tools and cites the tool & records.
   - `/app/ai-search`: test formulation/indication search (`/store` blocks Rx recommendations for customers).
   - `/app/automation`: scan 30-day sales velocity to generate a draft Purchase Order; verify **Only Owner** (`owner@sehatstock.pk`) can approve financial POs (staff cannot).
6. **Multi-Tenant Platform Super Admin**
   - Sign in at `http://localhost:5173/login` -> **Platform Super Admin** (`superadmin@sehatstock.pk` / `admin123`) -> `/super-admin`: inspect registered pharmacy tenants, activation/suspension toggles, PKR SaaS plans, and audit logs.
   - Also check `http://localhost:5173/app/integrations` (as Owner) -> click **`Test All Connections`**.

---

### 5. Fresh-Machine Setup for Chatwoot, WAHA WhatsApp & n8n Automations

Core MERN evaluation works without external tokens. To also activate live Chatwoot chat, WhatsApp messages, and n8n automations on a brand-new machine:

1. **Chatwoot (`http://localhost:3001`):**
   - Complete the 1-minute onboarding form (`http://localhost:3001/app/accounts/1/onboarding`), create a **Website Inbox** (`Settings -> Inboxes -> Add Inbox -> Website`, domain `http://localhost:5173`).
   - From that inbox's **Settings -> Script** toggle, copy `websiteToken` -> `CHATWOOT_WEBSITE_TOKEN` in `.env`; from **Configuration -> Identity Validation**, copy `Secret Key` -> `CHATWOOT_HMAC_TOKEN` in `.env`.
   - From **Profile Settings** (bottom-left initials), copy **Access Token** -> `CHATWOOT_API_ACCESS_TOKEN` in `.env`.
   - Under **Settings -> Integrations -> Webhooks**, add:
     - **Webhook #1 (API sync):** `http://api.sehatstock.local:5000/api/integrations/chatwoot/webhook` (events: `conversation_created`, `conversation_status_changed`, `conversation_updated`, `message_created`) -> copy its generated webhook secret into `CHATWOOT_WEBHOOK_SECRET` in `.env`.
     - **Webhook #2 (AI Auto-Reply via n8n):** `http://n8n.sehatstock.local:5678/webhook/sehatstock-chatwoot-support` (event: `message_created`).
   - Reload API so new tokens take effect: `docker compose up -d api`.
2. **WAHA WhatsApp (`http://localhost:3002/dashboard`):**
   - Sign in with username `admin` and password = `WAHA_API_KEY` from `.env`.
   - Open **Sessions -> `default`**, click the **QR** icon, and scan with WhatsApp (**Linked Devices**) until status turns green **`WORKING`**.
   - WAHA automatically posts events to `http://api:5000/api/integrations/waha/webhook`.
3. **n8n Workflows (`http://localhost:5678`):**
   - Create your local n8n owner login -> open **Credentials** (`http://localhost:5678/home/credentials`) and create **Header Auth** credentials:
     - `WAHA Auth` -> Name: `X-Api-Key`, Value: `<WAHA_API_KEY>`
     - `Chatwoot Auth` -> Name: `api_access_token`, Value: `<CHATWOOT_API_ACCESS_TOKEN>`
     - `SehatStock n8n Secret` -> Name: `x-n8n-secret`, Value: `<N8N_WEBHOOK_SECRET>`
     - *(Optional for scheduled B & C cron jobs)* `Owner API Auth` -> Name: `Authorization`, Value: `Bearer <owner-jwt-from-/api/auth/login>`
   - Import **each** of the 5 `.json` files in `integrations/n8n/workflows/` into **its own separate workflow** (**`+ -> Workflow -> ... -> Import from File`**), assign the matching credential on each HTTP Request node (and set your WhatsApp `<digits>@c.us` on Workflows C & E), save (`Ctrl+S`), and click **`Publish`**.

---

## Alternative: Local Host Dev (Without Docker)

If you want to run only the Node + React MERN app directly on your machine without Docker:

```bash
npm run install:all
cp .env.example .env   # set JWT_SECRET; keep MONGODB_URI blank + USE_IN_MEMORY_MONGO=true
npm run seed
npm run dev
```

> Leaving `MONGODB_URI` blank with `USE_IN_MEMORY_MONGO=true` boots an in-memory MongoDB Replica Set (`MongoMemoryReplSet`) with full ACID transaction support.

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

## Compiled Production Build (Localhost / Course Demo)

For compiled production images running on `localhost` instead of bind-mounted dev servers (`tsx watch` + Vite):
- Compile the backend (`npm --prefix server run build` -> `node dist/index.js`, `NODE_ENV=production`) and frontend (`npm --prefix client run build` -> serve `client/dist/` statically via Nginx proxying `/api` to `http://api:5000`).
- Databases (`mongo`, `redis`, `chatwoot-postgres`) already stay isolated inside `sehatstock_net` with no host ports exposed.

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

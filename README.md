# Sehat Stock — Multi-Tenant MERN Pharmacy Management SaaS

**Sehat Stock** is a full-stack **MERN** (MongoDB, Express.js, React, Node.js + TypeScript) Pharmacy Management SaaS platform combining:
- **Editorial Showcase & Interactive UI** preserving the Google AI Studio design system (`Archivo` + `Playfair` + `Yellowtail` + `Titan One`, `#faf3e4` / `#ef4a23` / `#141110`, GSAP + Lenis).
- **Multi-Tenant SaaS Isolation & 8-Role RBAC** (`PLATFORM_SUPER_ADMIN`, `PHARMACY_OWNER`, `PHARMACY_ADMIN`, `PHARMACY_MANAGER`, `PHARMACIST`, `CASHIER`, `INVENTORY_STAFF`, `CUSTOMER`).
- **Atomic FEFO Counter POS** with expired batch blocking, owner-authorized discount limits (>3%), 80mm thermal receipts, and traceable batch-restoring returns.
- **Public Storefronts (`/store/:slug`) & Customer Portal (`/portal`)** with private prescription uploads, pharmacist Rx verification, and real-time order tracking.
- **AI Suite**: Semantic Medicine Search (with clinical safety guard), Controlled MongoDB Operational Assistant, and AI Restock Automation with Owner approval.
- **Omnichannel Integrations**: Chatwoot website support & escalation, WAHA WhatsApp adapter (+ Meta Cloud API option), and 5 importable n8n workflow JSONs.

---

## Quick Start (Zero-Setup Local Development)

```bash
# 1. Install all dependencies (root, server, client)
npm run install:all

# 2. Run Express API (port 5000) + Vite React Client (port 5173)
npm run dev
```

On startup without `MONGODB_URI`, the Express server automatically boots a local **MongoDB Replica Set** (`MongoMemoryReplSet`) with full ACID transaction support and seeds Pakistani pharmacy demo data (`Central Health Pharmacy` + `Al-Shifa Care Pharmacy`).

For external MongoDB Atlas or Docker services (`MongoDB`, `Redis`, `Chatwoot`, `WAHA`, `n8n`), copy `.env.example` to `.env` and see `integrations/docker-compose.yml`.

---

## Project Structure

```text
sehatstock/
├── client/          # React 18 + Vite + TypeScript + Tailwind + GSAP/Lenis + Recharts
├── server/          # Express + TypeScript + Mongoose + JWT/RBAC + AI + Integrations
├── integrations/    # Docker Compose + n8n importable workflow JSONs
├── scripts/         # PG-to-Mongo migration script
└── docs/            # Audit, Architecture, API, Schema, Setup & Demo Guides
```

## Scripts

- `npm run dev` — Run `server` and `client` concurrently
- `npm run build` — Build both `server` (tsc) and `client` (Vite)
- `npm test` — Run backend Vitest + Supertest business logic & API suite
- `npm run seed` — Seed MongoDB manually

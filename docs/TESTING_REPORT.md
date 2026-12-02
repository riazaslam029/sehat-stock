# Sehat Stock — Verification & Testing Report

> **Date:** 2026-12-02  
> **Branch:** `feature/mern-complete-platform`  
> **Database Under Test:** Local MongoDB 4.4.29 Replica Set (`MongoMemoryReplSet` with WiredTiger ACID transactions)

---

## 1. Automated TypeScript & Production Build Checks
Executed via `npm run typecheck` and `npm run build` after final edits:
- **Backend TypeScript Check (`server/tsc --noEmit`):** Passed (0 errors).
- **Backend Production Build (`server/tsc -p tsconfig.json`):** Passed.
- **Frontend TypeScript Check (`client/tsc --noEmit`):** Passed (0 errors).
- **Frontend Production Build (`client/vite build`):** Passed (`dist/index.html`, CSS `43.30 kB`, JS `903.02 kB`, built in `3.94s`).

---

## 2. Backend Business Logic & API Integration Tests (`server/src/__tests__/businessLogic.test.ts`)
Executed via `npm test` (`vitest run` + `supertest`) — **11 / 11 Passed (2,814 ms)**:
1. **Expired Batch Blocking:** `POST /api/pos/checkout` rejects expired batch `PAN-EXP-99` with `400 EXPIRED_BATCH_BLOCKED`.
2. **FEFO Allocation:** `POST /api/pos/checkout` allocates earlier-expiring `PAN-24A` before `PAN-25B`.
3. **ACID Transaction Rollback:** Multi-line sale where item 2 has insufficient stock rolls back item 1 batch quantity cleanly (`400 INSUFFICIENT_STOCK`).
4. **Cashier Discount Limit Guard:** Discount > 3% by Cashier returns `403 OWNER_AUTH_REQUIRED`, and succeeds (`201`) when authorized with Pharmacy Owner password (`admin123`).
5. **Owner-Only Restock PO Approval:** Cashier receives `403`, Pharmacy Owner approves draft and creates real `PO-2026-*` Purchase Order (`200`).
6. **Multi-Tenant Isolation:** Tenant A (`central-health-pharmacy`) cannot read Tenant B (`al-shifa-pharmacy`) medicines, and vice versa.
7. **Customer & Super Admin RBAC:** Customer receives `403` on `/api/pos/catalog`, `/api/inventory/batches`, `/api/platform-admin/tenants`; Pharmacy Owner receives `403` on `/api/platform-admin/tenants`; Platform Super Admin receives `200`.
8. **Prescription-Only Order Blocking:** Uploading Rx via `/api/customer/prescriptions`, placing Rx order (`PRESCRIPTION_REVIEW`), confirming `ACCEPTED` fails (`403 PRESCRIPTION_NOT_APPROVED`) until Pharmacist approves at `/api/orders/prescriptions/:id/review`, after which `ACCEPTED` succeeds.
9. **Webhook Idempotency & Medical Escalation:** Duplicate Chatwoot (`evt-cw-unique-1001`) and WAHA (`evt-waha-unique-500`) webhooks return `status: "DUPLICATE"`; pregnancy dosage query triggers `escalated: true`.
10. **Traceable Returns:** Return against `INV-2026-080` generates `RET-*` voucher and restores `AUG-24C` batch quantity atomically.
11. **Controlled AI Assistant & Clinical Safety:** Operational AI executes `getLowStockMedicines` on MongoDB; customer symptom semantic search excludes `requiresPrescription: true` medicines.

---

## 3. Live Browser End-to-End Verification (`http://localhost:5173`)
Verified in headless browser against running Express API + Vite client (before final CSS/copy polish edits, after which `tsc` + `vite build` + `vitest` all re-passed):
- Editorial landing page (`/`) rendered with zero console/page errors.
- Storefront (`/store/central-health-pharmacy`) loaded branches & PKR catalog and added `Panadol 500mg` to cart.
- Staff login (`/login`) -> POS Terminal (`/app/pos`) completed sale (`INV-2026-733288`), rendered 80mm thermal receipt, and updated `/app/dashboard` KPIs & recent invoices.
- Customer Portal (`/customer/login` -> `/portal`) displayed active order `ORD-2026-1001` and portal tabs.
- Super Admin (`/super-admin`) listed both registered tenants (`Central Health Pharmacy`, `Al-Shifa Care Pharmacy`) and MRR (`PKR 24,000`).

---

## 4. External Integration Mode Note
In local evaluation without external Docker containers running, `CHATWOOT_BASE_URL`, `WAHA_BASE_URL`, and `N8N_BASE_URL` are unset, so external HTTP dispatch adapters cleanly record `SKIPPED_DISCONNECTED` / `DISCONNECTED` status while internal webhook idempotency, escalation rules, and support ticket flows execute against MongoDB. Start `integrations/docker-compose.yml` to connect live Chatwoot, WAHA, and n8n instances.

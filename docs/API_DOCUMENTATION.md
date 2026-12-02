# Sehat Stock — REST API Documentation

Base URL: `http://localhost:5000/api`  
Auth: HTTP-only cookie (`sehatstock_token`) or `Authorization: Bearer <jwt>`

---

## 1. Authentication (`/api/auth`)
- `POST /api/auth/login` — Staff or Platform Super Admin sign-in.  
  Body: `{ "email": "owner@sehatstock.pk", "password": "admin123" }`
- `POST /api/auth/demo-login` — Academic quick demo preset (`PHARMACY_OWNER`, `CASHIER`, `PHARMACIST`, `PHARMACY_MANAGER`, `INVENTORY_STAFF`, `PLATFORM_SUPER_ADMIN`).
- `POST /api/auth/register-pharmacy` — SaaS multi-tenant onboarding (creates Tenant, Pharmacy, Main Branch, Owner User, Subscription inside MongoDB transaction).
- `POST /api/auth/customer/signup` — Customer registration scoped to `pharmacySlug`.
- `POST /api/auth/customer/login` — Customer login scoped to `pharmacySlug`.
- `POST /api/auth/forgot-password` & `POST /api/auth/reset-password`
- `GET /api/auth/me` — Current authenticated actor, tenant & pharmacy.
- `POST /api/auth/logout` — Clears session cookie.

## 2. Public Storefronts (`/api/storefront`)
- `GET /api/storefront/plans` — Public SaaS subscription plans (PKR demo pricing).
- `GET /api/storefront/pharmacies` — List active pharmacy storefronts.
- `GET /api/storefront/:slug?branchId=&search=&category=` — Public medicine catalog (omits purchase prices, supplier names, and margins).

## 3. Customer Portal (`/api/customer`) [Role: CUSTOMER]
- `GET /api/customer/profile`, `PATCH /api/customer/profile`, `POST /api/customer/change-password`
- `POST /api/customer/addresses`, `DELETE /api/customer/addresses/:addressId`
- `POST /api/customer/prescriptions` (multipart `file`) — Private upload (JPG/PNG/WEBP/PDF ≤5MB).
- `GET /api/customer/prescriptions`, `GET /api/customer/prescriptions/:id/file`
- `POST /api/customer/orders` — Places order; Rx-only items force `PRESCRIPTION_REVIEW`.
- `GET /api/customer/orders`, `POST /api/customer/orders/:id/cancel`, `GET /api/customer/notifications`

## 4. POS & Sales (`/api/pos`) [Role: Pharmacy Staff]
- `GET /api/pos/catalog?branchId=` — Unexpired batches sorted by FEFO (`expiryDate ASC`).
- `POST /api/pos/checkout` — Atomic MongoDB transaction: blocks expired batches (`400 EXPIRED_BATCH_BLOCKED`), allocates FEFO, enforces discount threshold (`403 OWNER_AUTH_REQUIRED`), deducts stock, writes `Sale`, `SaleItem`, `Invoice`, `StockMovement`.
- `GET /api/pos/sales`, `GET /api/pos/invoices`

## 5. Inventory, Medicines, Suppliers, Purchases, Returns
- `GET/POST /api/medicines`, `PATCH/DELETE /api/medicines/:id`
- `GET /api/inventory/batches`, `GET /api/inventory/summary`, `POST /api/inventory/batches`, `POST /api/inventory/adjust`, `GET /api/inventory/movements`
- `GET/POST /api/suppliers`, `GET /api/suppliers/:id`, `POST /api/suppliers/:id/payments`
- `GET/POST /api/purchases`, `POST /api/purchases/:id/receive`
- `GET /api/returns/lookup/:invoiceNumber`, `GET/POST /api/returns` (restores batch stock atomically)
- `GET /api/reports/summary`

## 6. Online Orders & Prescriptions (`/api/orders`) [Role: Pharmacy Staff / Pharmacist]
- `GET /api/orders/orders`, `PATCH /api/orders/orders/:id/status`
- `GET /api/orders/prescriptions`, `GET /api/orders/prescriptions/:id/file`, `POST /api/orders/prescriptions/:id/review`

## 7. AI Tools (`/api/ai`)
- `POST /api/ai/semantic-search` — Gemini + Clinical Ontology (blocks Rx recommendations on customer symptom queries).
- `POST /api/ai/assistant` — Controlled read-only MongoDB tools with execution trace.
- `GET /api/ai/restock`, `POST /api/ai/restock/scan`, `POST /api/ai/restock/:id/approve` (Owner-only), `POST /api/ai/restock/:id/reject`

## 8. Platform Super Admin (`/api/platform-admin`) [Role: PLATFORM_SUPER_ADMIN]
- `GET /api/platform-admin/overview`
- `GET /api/platform-admin/tenants`, `PATCH /api/platform-admin/tenants/:tenantId/status`, `PATCH /api/platform-admin/tenants/:tenantId/subscription`
- `GET /api/platform-admin/plans`, `PATCH /api/platform-admin/plans/:id`
- `GET /api/platform-admin/audit-logs`

## 9. Integrations (`/api/integrations`)
- `GET /api/integrations/status`
- `GET /api/integrations/chatwoot/widget-config`, `POST /api/integrations/chatwoot/support`, `GET /api/integrations/chatwoot/my-tickets`, `GET /api/integrations/chatwoot/conversations`, `POST /api/integrations/chatwoot/tickets/:id/reply`, `POST /api/integrations/chatwoot/webhook`
- `GET /api/integrations/waha/status`, `POST /api/integrations/waha/send`, `POST /api/integrations/waha/webhook`
- `GET /api/integrations/n8n/tools/pharmacy-info/:slug`, `GET /api/integrations/n8n/tools/medicine-availability`, `POST /api/integrations/n8n/tools/order-status`

# Sehat Stock — Teacher Evaluation & Demonstration Guide (MERN SaaS)

> **Demo Accounts (Seeded Automatically on Startup):**
> - **Platform Super Admin:** `superadmin@sehatstock.pk` / `admin123`
> - **Pharmacy Owner (Central Health):** `owner@sehatstock.pk` / `admin123`
> - **Pharmacist:** `pharmacist@sehatstock.pk` / `demo1234`
> - **Counter Cashier:** `cashier@sehatstock.pk` / `staff123`
> - **Branch Manager:** `manager@sehatstock.pk` / `demo1234`
> - **Inventory Staff:** `inventory@sehatstock.pk` / `demo1234`
> - **Customer (Central Health):** `customer@sehatstock.pk` / `demo1234`

---

## 10 Demonstration Walkthroughs

1. **Demo 1: SaaS Registration** — Visit `/register-pharmacy`, create a pharmacy tenant (e.g. `lahore-med-care`), select a plan, and land directly in `/app/dashboard` with an isolated MongoDB tenant & branch.
2. **Demo 2: Pharmacy POS** — Sign in at `/login` as **Counter Cashier**, open `/app/pos`, add `Panadol 500mg` (notice FEFO picks `PAN-24A` first and never exposes `PAN-EXP-99`), try `10%` discount to trigger the Owner Password modal (`admin123`), and print the 80mm thermal receipt.
3. **Demo 3: Inventory & FEFO** — Open `/app/inventory`, register a new batch with manufacturing/expiry dates, filter **NEAR EXPIRY** (`AUG-24C`, `SFT-24D`) and **EXPIRED** (`PAN-EXP-99`), and test manual stock adjustment.
4. **Demo 4: Customer Portal & Storefront** — Visit `/store/central-health-pharmacy`, switch branches, browse OTC vs Rx medicines, add OTC items to cart, sign in as `customer@sehatstock.pk`, place a COD/Pickup order, and track it in `/portal`.
5. **Demo 5: Prescription Verification** — Add `Augmentin 625mg` (Rx Required) on the storefront, upload a prescription image/PDF (stored privately), verify the order stays in `PRESCRIPTION_REVIEW`, sign in as **Pharmacist** (`/app/prescriptions`), approve it, and accept the order in `/app/orders`.
6. **Demo 6: Customer Support (Chatwoot)** — In `/portal` → **Support**, send a message; inspect the ticket & Chatwoot bridge in `/app/integrations` (and live Chatwoot inbox when `CHATWOOT_*` env vars are active).
7. **Demo 7: WhatsApp (WAHA)** — In `/app/integrations`, test sending a WhatsApp notification via the WAHA adapter (shows `CONNECTED` when WAHA container is running, or `WAHA_DISCONNECTED` cleanly in offline mode).
8. **Demo 8: AI Support & Escalation** — In `/portal` → **Support**, ask *"What dosage is safe during pregnancy?"* — verify immediate human pharmacist escalation (`status: ESCALATED`) and safety notice. Also test `integrations/n8n/workflows/workflow-d-ai-customer-support.json`.
9. **Demo 9: AI Restocking** — Open `/app/automation`, click **Trigger AI Restock Scan**, verify Cashier cannot approve (403), then sign in as **Pharmacy Owner** and click **Approve & Create PO** to generate a real `PO-2026-*` record.
10. **Demo 10: Platform Super Admin** — Sign in as **SaaS Super Admin** at `/login` → `/super-admin` to inspect all tenants, MRR in PKR, activate/suspend pharmacies, change subscription plans, and view platform audit logs.

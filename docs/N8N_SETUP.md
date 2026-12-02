# n8n AI & Automation Workflows Guide

Importable workflow JSONs are stored in `integrations/n8n/workflows/`:
1. `workflow-a-order-notifications.json` — Order created/updated webhook → WhatsApp confirmation via WAHA.
2. `workflow-b-stock-expiry-monitoring.json` — Scheduled 6-hour inventory check → triggers AI restock scan.
3. `workflow-c-daily-pharmacy-summary.json` — Daily 10:00 PM PKT summary from `/api/reports/summary` → Owner WhatsApp digest.
4. `workflow-d-ai-customer-support.json` — Chatwoot incoming message → intent classification → safe FAQ API or Pharmacist/Human escalation.
5. `workflow-e-restock-approval.json` — Restock draft webhook → notifies Pharmacy Owner for human-in-the-loop approval.

## Setup Steps
1. Start n8n:
   ```bash
   docker compose -f integrations/docker-compose.yml --profile n8n up -d
   ```
2. Open `http://localhost:5678`, go to **Workflows → Import from File**, and import each JSON from `integrations/n8n/workflows/`.
3. Configure HTTP Header Auth credentials in n8n (never store API tokens in JSON exports!) and set `N8N_BASE_URL=http://localhost:5678` in `.env`.
4. Activate each workflow in n8n and test using the **Test Workflow** button or `/app/integrations`.

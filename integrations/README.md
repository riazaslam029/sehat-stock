# Sehat Stock Free Integrations (`integrations/`)

All 4 external services support **100% free** self-hosted or free cloud tiers:

| Service | Free Option | Default Port / URL | Purpose |
| :--- | :--- | :--- | :--- |
| **MongoDB** | MongoDB Atlas M0 Free Tier (already connected in `.env`) OR Docker `mongo:7.0` (`rs0`) | `27017` / Atlas SRV | Multi-tenant SaaS database + ACID FEFO transactions |
| **Chatwoot** | Self-hosted Docker (`chatwoot/chatwoot:latest`) OR Chatwoot Cloud Free Plan (`app.chatwoot.com`) | `http://localhost:3001` | Omnichannel live chat widget & pharmacist support inbox |
| **WAHA** | Self-hosted Docker (`devlikeapro/waha:latest`) OR Meta WhatsApp Cloud Free Tier (1,000 service convs/mo) | `http://localhost:3002` | WhatsApp QR gateway feeding Chatwoot + order/stock alerts |
| **n8n** | Self-hosted Docker (`n8nio/n8n:latest`) OR Node `npx n8n` | `http://localhost:5678` | AI triage, order alerts, expiry cron & owner restock drafts |

## Quick Commands (Requires Docker Desktop)

```bash
# Start Chatwoot (+ Postgres + Redis + Prepare + Sidekiq), WAHA, and n8n
npm run integrations:up

# Stop containers cleanly (preserves volumes)
npm run integrations:down
```

Importable n8n workflow JSONs are in `integrations/n8n/workflows/`. See [CHATWOOT_SETUP.md](../docs/CHATWOOT_SETUP.md), [WAHA_SETUP.md](../docs/WAHA_SETUP.md), and [N8N_SETUP.md](../docs/N8N_SETUP.md) or open `/app/integrations` inside the workspace.

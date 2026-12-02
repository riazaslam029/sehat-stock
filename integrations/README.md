# Sehat Stock Integrations (`integrations/`)

Optional containerized services for full omnichannel support and workflow automation:
- **MongoDB 7.0 Replica Set** (`27017`)
- **Redis 7** (`6379`)
- **Chatwoot** (`3001`) — `--profile chatwoot`
- **WAHA WhatsApp HTTP API** (`3002`) — `--profile waha`
- **n8n Workflow Automation** (`5678`) — `--profile n8n`

Start all integration services:
```bash
docker compose -f integrations/docker-compose.yml --profile integrations up -d
```

Importable n8n workflow JSONs are in `integrations/n8n/workflows/`. See `docs/CHATWOOT_SETUP.md`, `docs/WAHA_SETUP.md`, and `docs/N8N_SETUP.md`.

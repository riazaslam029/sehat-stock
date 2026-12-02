# WAHA WhatsApp Setup Guide

## Flow
`Customer WhatsApp -> WAHA -> Chatwoot -> Human Agent -> Customer`

## Features Implemented
- **Provider Adapter (`server/src/integrations/waha/wahaService.ts`)**: Supports `WahaProvider` (default) and `MetaCloudProvider` (`WHATSAPP_PROVIDER=meta`).
- **Idempotency & Consent**: Prevents duplicate message sends via `IntegrationEvent` (`{ provider: "WAHA", eventId }`) and checks `customer.whatsappOptIn` before outbound messages.
- **Optional Local Dev**: If `WAHA_BASE_URL` is blank, the MERN app runs cleanly and reports WAHA as `DISCONNECTED` in `/app/integrations`.

## Setup Steps
1. Start WAHA with Docker Compose:
   ```bash
   docker compose -f integrations/docker-compose.yml --profile waha up -d
   ```
2. Open WAHA Dashboard (`http://localhost:3002`), start session `default`, and scan the QR code with WhatsApp.
3. Configure WAHA's built-in **Chatwoot App** pointing to `http://chatwoot:3000` (or your Chatwoot URL) so WhatsApp chats appear directly inside Chatwoot.
4. Set `WAHA_BASE_URL=http://localhost:3002` and `WAHA_API_KEY` in `.env`.
5. Configure WAHA webhook to `http://host.docker.internal:5000/api/integrations/waha/webhook`.

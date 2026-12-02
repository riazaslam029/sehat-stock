# Chatwoot Customer Support Setup Guide

## Architecture
- **Website Widget**: `client/src/components/ChatwootWidget.tsx` loads the Chatwoot SDK using only `CHATWOOT_BASE_URL` and `CHATWOOT_WEBSITE_TOKEN` fetched from `/api/integrations/chatwoot/widget-config`. API access tokens are strictly kept server-side.
- **HMAC Identity Verification**: When `CHATWOOT_HMAC_TOKEN` is set, the backend signs `${tenantId}:${customerId}` so Chatwoot verifies customer identity.
- **Tenant Isolation**: Conversations are tagged with `tenantId` and `pharmacySlug` in `additional_attributes`, mapped in MongoDB (`ChatwootConversationMapping`), and filtered by `req.tenantId`.
- **Medical Escalation**: Queries mentioning dosage, drug interactions, pregnancy, adverse reactions, diagnosis, emergencies, or human pharmacist requests automatically flag `escalatedToHuman: true` and alert staff.

## Setup Steps
1. Start Chatwoot via Docker Compose:
   ```bash
   docker compose -f integrations/docker-compose.yml --profile chatwoot up -d
   ```
2. Open `http://localhost:3001`, create an account & a **Website Inbox**.
3. Copy the Website Token into `CHATWOOT_WEBSITE_TOKEN`, Account ID into `CHATWOOT_ACCOUNT_ID`, Inbox ID into `CHATWOOT_INBOX_ID`, and Profile API Access Token into `CHATWOOT_API_ACCESS_TOKEN` in `.env`.
4. Add a Chatwoot Webhook pointing to `http://host.docker.internal:5000/api/integrations/chatwoot/webhook` subscribing to `message_created`, `conversation_created`, `conversation_updated`, and `conversation_status_changed`.

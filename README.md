# Webhook Reliability Service

Internal service responsible for ingesting incoming webhook events, persisting event state in MongoDB, and dispatching downstream side effects to an external partner API.

## Architecture Overview

- **`src/app.ts` / `src/server.ts`**: Express HTTP server bootstrap and graceful shutdown.
- **`src/routes/webhook.routes.ts`**: REST endpoints for webhook ingestion and status inspection.
- **`src/controllers/webhook.controller.ts`**: Request validation and HTTP response mapping.
- **`src/services/webhookProcessor.service.ts`**: Event persistence, status transitions, and external dispatch orchestration.
- **`src/services/externalClient.ts`**: HTTP client for the downstream side-effect service.
- **`src/models/webhookEvent.model.ts`**: Mongoose schema for `webhook_events`.
- **`external-service/server.ts`**: Standalone mock downstream service supporting `Idempotency-Key` headers and exposing side-effect counters (`/api/stats`, `/api/reset`).

## Running with Docker Compose

The Docker Compose stack starts:
- `mongo` on port `27017`
- `external-service` on port `4000`
- `app-1` on port `3001`
- `app-2` on port `3002`

```bash
docker compose up --build
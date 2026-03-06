# Group Buying Backend (Common E-commerce)

This project provides a Node.js + Express + PostgreSQL backend for a **common e-commerce group-buying** workflow.

## Core behavior
- Users join a campaign for a product.
- Campaign has `moq` (minimum order quantity) and `deadline_at`.
- User payment is authorized with Stripe (`capture_method: manual`) when joining.
- If MOQ is reached, all authorizations are captured and campaign succeeds.
- If deadline passes before MOQ, authorizations are canceled and campaign fails (treated as auto refund/release).

## Setup
1. Copy environment variables:
   ```bash
   cp .env.example .env
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Create tables:
   ```bash
   psql "$DATABASE_URL" -f schema.sql
   ```
4. Run service:
   ```bash
   npm run dev
   ```

## Database schema
See `schema.sql` for complete table definitions:
- `users`
- `products`
- `campaigns`
- `campaign_orders`

## API routes
Base URL: `/api`

### Create user
`POST /api/users`
```json
{
  "email": "alice@example.com",
  "fullName": "Alice"
}
```

### Create product
`POST /api/products`
```json
{
  "name": "Wireless Mouse",
  "description": "2.4G ergonomic mouse",
  "unitPriceCents": 1999,
  "currency": "usd"
}
```

### Create campaign
`POST /api/campaigns`
```json
{
  "productId": 1,
  "title": "Weekend Group Deal",
  "moq": 20,
  "deadlineAt": "2026-01-01T12:00:00Z"
}
```

### Join campaign (Stripe authorization)
`POST /api/campaigns/:campaignId/join`
```json
{
  "userId": 1,
  "quantity": 2,
  "paymentMethodId": "pm_card_visa"
}
```

### Get campaign status
`GET /api/campaigns/:campaignId`

## MOQ and deadline logic
- On each join, backend updates `joined_quantity`.
- If `joined_quantity >= moq`, backend settles immediately:
  - campaign status => `succeeded`
  - all order intents => `captured`
- If campaign remains open until deadline, cron settles:
  - campaign status => `failed`
  - all order intents => `refunded` (via canceled authorization)

## Cron job
- Implemented with `node-cron` in `src/jobs/deadlineJob.js`.
- Default schedule: every minute (`*/1 * * * *`).
- Configurable via `CRON_SCHEDULE` env variable.

## Notes
- For production, add input validation and idempotency handling for Stripe calls.
- Webhook handling can be added for stronger payment-state reconciliation.

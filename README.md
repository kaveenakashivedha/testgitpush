# Hotel Booking System

Harborline Hotel — a full-stack **T3** application (Next.js, TypeScript, tRPC, Prisma, PostgreSQL) for guest booking, payments, front-desk operations, and administration.

## Architecture Pattern

Pattern: T3 (Next.js + TypeScript + PostgreSQL via Prisma)

### Stack

- Frontend: Next.js
- Backend: Next.js / tRPC
- Database: PostgreSQL
- Runtime: Docker
- Preview DO Image: 242518726

### Docker Images

- Node: `node:24.19.0-alpine`
- Postgres: `postgres:16.15-alpine`


## Quick start

```bash
docker compose up --build
```

- App (preview map): [http://localhost:5179](http://localhost:5179) (`PREVIEW_PORT`)
- Alternate host map: [http://localhost:8900](http://localhost:8900) (`BACKEND_PORT`)

Copy `.env.example` to `.env` for local overrides.

### Demo accounts (seeded)

| Role | Email | Password |
|------|-------|----------|
| Guest | `guest@example.com` | `password123` |
| Administrator | `admin@hotel.com` | `password123` |
| Front desk | `frontdesk@hotel.com` | `password123` |

## Database Migrations

This project uses **Prisma migrations**.

### Development

```bash
npx prisma migrate dev --name schema_update
npx prisma migrate dev
```

### Production

Apply versioned migrations only after the database is reachable. Never generate
new migrations, flush, reset, or drop the database during deploy.

```bash
npx prisma migrate deploy
```

### Creating a migration

```bash
npx prisma migrate dev --name schema_update
```

Inspect existing migration files first. Add a **new** revision for schema
changes. Do not delete, rewrite, squash, or reset existing migrations.

### Applying migrations

```bash
npx prisma migrate dev
```

Destructive operations (drop column/table, null to required, type changes,
renames) can cause data loss. Prefer add + backfill + later remove, and
document any unavoidable data-loss risk in the migration file.


## Local development (without Docker)

1. Start PostgreSQL and set `DATABASE_URL` in `.env`.
2. `cd frontend && npm install`
3. `npx prisma migrate dev`
4. `npx tsx prisma/seed.ts`
5. `npm run dev`

## Features

- Guest registration (email verification flow) and login
- Room search by dates, guests, and room type
- Room details (photos, amenities, capacity, pricing)
- Multi-room booking, mock payment gateway, confirmation email log
- Pay, view, modify, and cancel bookings (policy-aware)
- Post-stay ratings and reviews
- Admin: rooms, room types, rates, occupancy/revenue reports
- Front desk: check-in/out, room status board

## CORS / hosts

Configure via `.env`: `ALLOWED_ORIGINS`, `FRONTEND_URL`, `CORS_ALLOWED_ORIGINS`, `CSRF_TRUSTED_ORIGINS`, `ALLOWED_HOSTS` (defaults `*` for preview). Credentials-friendly CORS defaults are documented in `.env.example`.
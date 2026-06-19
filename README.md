# EMS Monorepo — TypeORM + PostgreSQL Setup Guide

## Prerequisites

- Node.js 20+
- Docker Desktop (for local PostgreSQL)
- npm 9+

---

## 1. Install dependencies

```bash
# From monorepo root
npm install
```

---

## 2. Start local PostgreSQL

```bash
docker compose up -d
```

This starts PostgreSQL 16 on `localhost:5432` with:
- Database: `ems`
- User: `ems_user`
- Password: `ems_password`

Verify it's running:
```bash
docker compose ps
# ems_postgres should show "healthy"
```

---

## 3. Create your .env file

```bash
cp .env.example .env
```

Open `.env` and fill in `AUTH_JWT_PUBLIC_KEY` with the RS256 public key from
your Central Auth Service. All other values work out of the box for local Docker.

---

## 4. Run the database migration

This creates all 9 tables across the four services in one shot:

```bash
npm run migration:run
```

To verify what ran:
```bash
npm run migration:show
```

To undo the last migration:
```bash
npm run migration:revert
```

---

## 5. Start the services

Open four terminals (or use a process manager like `pm2` or `concurrently`):

```bash
# Terminal 1 – API Gateway (port 3000)
npm run start:api-gateway

# Terminal 2 – Transaction & PSS Service (port 3001)
npm run start:transaction

# Terminal 3 – Time Tracking & SLA Service (port 3002)
npm run start:sla

# Terminal 4 – Audit Log Service (port 3003)
npm run start:audit
```

Or run all four in parallel:
```bash
npx concurrently \
  "npm run start:api-gateway" \
  "npm run start:transaction" \
  "npm run start:sla" \
  "npm run start:audit"
```

---

## 6. Verify the database connection

Connect to the database with psql:
```bash
docker exec -it ems_postgres psql -U ems_user -d ems
```

Check all tables were created:
```sql
\dt
```

Expected tables:
```
 audit_dispatch_queue
 audit_events
 compliance_snapshots
 pss_queue
 pss_reference_cache
 pss_utilization_submissions
 service_performance_metrics
 transactions
 typeorm_migrations
 users
```

---

## Folder structure

```
ems/
├── apps/
│   ├── api-gateway/src/
│   │   ├── app.module.ts          ← TypeOrmModule + JwtModule
│   │   ├── main.ts                ← boots on port 3000
│   │   ├── entities/user.entity.ts
│   │   └── common/guards.ts       ← JwtAuthGuard, OfficeScopeGuard
│   │
│   ├── transaction-pss-service/src/
│   │   ├── app.module.ts          ← TypeOrmModule + ScheduleModule
│   │   ├── main.ts                ← boots on port 3001
│   │   ├── entities/
│   │   │   ├── transaction.entity.ts
│   │   │   ├── pss-queue.entity.ts
│   │   │   └── pss-reference-cache.entity.ts
│   │   ├── modules/
│   │   │   ├── transaction.service.ts
│   │   │   ├── pss-queue.service.ts       ← @Cron retry dispatcher
│   │   │   └── pss-reference-cache.service.ts ← @Cron refresh
│   │   └── controllers/transaction.controller.ts
│   │
│   ├── time-tracking-sla-service/src/
│   │   ├── app.module.ts          ← TypeOrmModule + ScheduleModule
│   │   ├── main.ts                ← boots on port 3002
│   │   ├── entities/sla.entities.ts
│   │   ├── modules/sla-computation.service.ts
│   │   └── controllers/sla.controller.ts
│   │
│   └── audit-log-service/src/
│       ├── app.module.ts          ← TypeOrmModule + HttpModule + ScheduleModule
│       ├── main.ts                ← boots on port 3003
│       ├── entities/
│       │   ├── audit-event.entity.ts
│       │   └── audit-dispatch-queue.entity.ts
│       ├── modules/
│       │   ├── audit-log.service.ts
│       │   └── audit-dispatch.scheduler.ts ← @Cron every 30s
│       └── controllers/audit.controller.ts
│
├── src/migrations/
│   └── 1700000000000-EmsInitialSchema.ts  ← single migration, all tables
│
├── docker-compose.yml             ← PostgreSQL 16
├── nest-cli.json                  ← monorepo project config
├── typeorm.datasource.ts          ← CLI DataSource (migration commands)
├── tsconfig.json
├── package.json
└── .env.example
```

---

## Common errors

### `password authentication failed`
→ Check `DB_USER` and `DB_PASS` in `.env` match `docker-compose.yml`.

### `relation "users" does not exist`
→ Migration hasn't run yet. Run `npm run migration:run`.

### `Cannot find module '@nestjs/schedule'`
→ Run `npm install @nestjs/schedule`.

### TypeORM logs `synchronize: true warning`
→ Never use `synchronize: true` in this project. Always use `npm run migration:run`.

### PSS reference cache logs `PSS unreachable`
→ Expected in local development if PSS isn't running. Services fall back to
  stale cache and continue operating normally.

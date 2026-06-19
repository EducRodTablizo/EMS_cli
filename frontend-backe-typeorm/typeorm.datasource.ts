/**
 * typeorm.datasource.ts  ← root of monorepo
 *
 * Used ONLY by the TypeORM CLI for migration commands:
 *   npm run migration:run
 *   npm run migration:generate -- src/migrations/MyMigration
 *   npm run migration:show
 *   npm run migration:revert
 *
 * This is separate from the per-app TypeOrmModule.forRootAsync() configs
 * because the CLI needs a concrete DataSource instance at import time,
 * not an async factory wired through NestJS DI.
 *
 * It loads all entities from all four services so a single migration set
 * covers the entire shared database schema.
 */

import 'reflect-metadata';
import { DataSource } from 'typeorm';
import * as dotenv from 'dotenv';
import { resolve } from 'path';

// Load .env from monorepo root
dotenv.config({ path: resolve(__dirname, '.env') });

export const AppDataSource = new DataSource({
  type: 'postgres',
  host: process.env.DB_HOST ?? 'localhost',
  port: Number(process.env.DB_PORT ?? 5432),
  username: process.env.DB_USER,
  password: process.env.DB_PASS,
  database: process.env.DB_NAME ?? 'ems',

  synchronize: false, // never true in production
  logging: true,

  // ── Entities from all four services ────────────────────────────────────
  entities: [
    // API Gateway
    'apps/api-gateway/src/entities/**/*.entity.ts',
    // Transaction & PSS
    'apps/transaction-pss-service/src/entities/**/*.entity.ts',
    // Time Tracking & SLA
    'apps/time-tracking-sla-service/src/entities/**/*.entity.ts',
    // Audit Log
    'apps/audit-log-service/src/entities/**/*.entity.ts',
  ],

  // ── Single migration folder at monorepo root ────────────────────────────
  migrations: ['src/migrations/**/*.ts'],
  migrationsTableName: 'typeorm_migrations',
});

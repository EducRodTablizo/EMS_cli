/**
 * TypeORM DataSource configurations
 * One config per microservice. In NestJS each service imports its own
 * TypeOrmModule.forRoot(...) in its AppModule.
 *
 * All services share the same PostgreSQL cluster; schemas are isolated
 * by table-name prefix rather than separate databases so that a single
 * read-replica connection can serve cross-service read queries without
 * needing a separate service hop.
 */

import { DataSourceOptions } from 'typeorm';

const base: Partial<DataSourceOptions> = {
  type: 'postgres',
  host: process.env.DB_HOST ?? 'localhost',
  port: Number(process.env.DB_PORT ?? 5432),
  username: process.env.DB_USER,
  password: process.env.DB_PASS,
  synchronize: false,          // always false in production; use migrations
  migrationsRun: true,
  logging: process.env.NODE_ENV !== 'production',
};

// ── 1. API Gateway ────────────────────────────────────────────────────────

export const apiGatewayDataSource: DataSourceOptions = {
  ...(base as DataSourceOptions),
  database: process.env.DB_NAME ?? 'ems',
  entities: [__dirname + '/api-gateway/src/entities/**/*.entity{.ts,.js}'],
  migrations: [__dirname + '/api-gateway/src/migrations/**/*{.ts,.js}'],
};

// ── 2. Transaction & PSS Service ──────────────────────────────────────────

export const transactionDataSource: DataSourceOptions = {
  ...(base as DataSourceOptions),
  database: process.env.DB_NAME ?? 'ems',
  entities: [
    __dirname + '/transaction-pss-service/src/entities/**/*.entity{.ts,.js}',
  ],
  migrations: [
    __dirname + '/transaction-pss-service/src/migrations/**/*{.ts,.js}',
  ],
};

// ── 3. Time Tracking & SLA Service ───────────────────────────────────────

export const slaDataSource: DataSourceOptions = {
  ...(base as DataSourceOptions),
  database: process.env.DB_NAME ?? 'ems',
  entities: [
    // Needs read access to Transaction table (owned by transaction-pss-service)
    __dirname + '/transaction-pss-service/src/entities/transaction.entity{.ts,.js}',
    __dirname + '/time-tracking-sla-service/src/entities/**/*.entity{.ts,.js}',
  ],
  migrations: [
    __dirname + '/time-tracking-sla-service/src/migrations/**/*{.ts,.js}',
  ],
};

// ── 4. Audit Log Service ──────────────────────────────────────────────────

export const auditDataSource: DataSourceOptions = {
  ...(base as DataSourceOptions),
  database: process.env.DB_NAME ?? 'ems',
  entities: [
    __dirname + '/audit-log-service/src/entities/**/*.entity{.ts,.js}',
  ],
  migrations: [
    __dirname + '/audit-log-service/src/migrations/**/*{.ts,.js}',
  ],
};

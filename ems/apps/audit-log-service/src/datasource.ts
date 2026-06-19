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
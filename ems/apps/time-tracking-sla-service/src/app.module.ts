
// ─────────────────────────────────────────────────────────────────────────────
// 3. TIME TRACKING & SLA SERVICE — AppModule
// ─────────────────────────────────────────────────────────────────────────────
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';

// Entities owned by this service
import {
  ComplianceSnapshot,
  ServicePerformanceMetric,
  PssUtilizationSubmission,
} from './entities/sla.entities';

// Read-only cross-service: Transaction table is owned by transaction-pss-service
// In a monorepo the entity class is imported directly; TypeORM uses the
// same underlying table — no duplication.
import { Transaction } from '../../transaction-pss-service/src/entities/transaction.entity';

import { SlaComputationService } from './modules/sla-computation.service';
import { SlaController } from './controllers/sla.controller';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '../../.env',
    }),

    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (cfg: ConfigService) => ({
        type: 'postgres',
        host: cfg.getOrThrow<string>('DB_HOST'),
        port: cfg.get<number>('DB_PORT', 5432),
        username: cfg.getOrThrow<string>('DB_USER'),
        password: cfg.getOrThrow<string>('DB_PASS'),
        database: cfg.get<string>('DB_NAME', 'ems'),
        entities: [
          Transaction,              // read-only — owned by transaction-pss-service
          ComplianceSnapshot,
          ServicePerformanceMetric,
          PssUtilizationSubmission,
        ],
        synchronize: false,
        migrationsRun: false,
        logging: cfg.get('NODE_ENV') !== 'production',
        ssl: cfg.get('NODE_ENV') === 'production'
          ? { rejectUnauthorized: false }
          : false,
        extra: { max: 10, idleTimeoutMillis: 30000 },
      }),
      inject: [ConfigService],
    }),

    TypeOrmModule.forFeature([
      Transaction,
      ComplianceSnapshot,
      ServicePerformanceMetric,
      PssUtilizationSubmission,
    ]),

    ScheduleModule.forRoot(),
  ],
  controllers: [SlaController],
  providers: [SlaComputationService],
})
export class SlaAppModule {}

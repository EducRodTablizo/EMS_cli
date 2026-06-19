/**
 * NestJS AppModule wiring snippets — one per microservice.
 * Each service bootstraps independently with its own TypeOrmModule.
 */

// ─────────────────────────────────────────────────────────────────────────────
// 1. API GATEWAY — AppModule
// ─────────────────────────────────────────────────────────────────────────────

import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtModule } from '@nestjs/jwt';
import { ConfigModule, ConfigService } from '@nestjs/config';

// Entities
import { User } from './api-gateway/src/entities/user.entity';

// Guards
import {
  JwtAuthGuard,
  OfficeScopeGuard,
  AuthAndScopeGuard,
} from './api-gateway/src/common/guards';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRootAsync({
      useFactory: (cfg: ConfigService) => ({
        type: 'postgres',
        host: cfg.get('DB_HOST'),
        port: cfg.get<number>('DB_PORT', 5432),
        username: cfg.get('DB_USER'),
        password: cfg.get('DB_PASS'),
        database: cfg.get('DB_NAME', 'ems'),
        entities: [User],
        synchronize: false,
        migrationsRun: true,
      }),
      inject: [ConfigService],
    }),
    TypeOrmModule.forFeature([User]),
    JwtModule.registerAsync({
      useFactory: (cfg: ConfigService) => ({
        // Public key from Central Auth Service; used for verify-only (no local signing)
        publicKey: cfg.getOrThrow('AUTH_JWT_PUBLIC_KEY'),
        signOptions: { algorithm: 'RS256' },
      }),
      inject: [ConfigService],
    }),
  ],
  providers: [JwtAuthGuard, OfficeScopeGuard, AuthAndScopeGuard],
  exports: [JwtAuthGuard, OfficeScopeGuard, AuthAndScopeGuard, JwtModule],
})
export class ApiGatewayAppModule {}


// ─────────────────────────────────────────────────────────────────────────────
// 2. TRANSACTION & PSS SERVICE — AppModule
// ─────────────────────────────────────────────────────────────────────────────

import { Transaction } from './transaction-pss-service/src/entities/transaction.entity';
import { PssQueue } from './transaction-pss-service/src/entities/pss-queue.entity';
import { PssReferenceCache } from './transaction-pss-service/src/entities/pss-reference-cache.entity';
import { TransactionService } from './transaction-pss-service/src/modules/transaction.service';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRootAsync({
      useFactory: (cfg: ConfigService) => ({
        type: 'postgres',
        host: cfg.get('DB_HOST'),
        port: cfg.get<number>('DB_PORT', 5432),
        username: cfg.get('DB_USER'),
        password: cfg.get('DB_PASS'),
        database: cfg.get('DB_NAME', 'ems'),
        entities: [Transaction, PssQueue, PssReferenceCache],
        synchronize: false,
        migrationsRun: true,
      }),
      inject: [ConfigService],
    }),
    TypeOrmModule.forFeature([Transaction, PssQueue, PssReferenceCache]),
  ],
  providers: [TransactionService],
  exports: [TransactionService],
})
export class TransactionPssAppModule {}


// ─────────────────────────────────────────────────────────────────────────────
// 3. TIME TRACKING & SLA SERVICE — AppModule
// ─────────────────────────────────────────────────────────────────────────────

import {
  ComplianceSnapshot,
  ServicePerformanceMetric,
  PssUtilizationSubmission,
} from './time-tracking-sla-service/src/entities/sla.entities';
import { SlaComputationService } from './time-tracking-sla-service/src/modules/sla-computation.service';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRootAsync({
      useFactory: (cfg: ConfigService) => ({
        type: 'postgres',
        host: cfg.get('DB_HOST'),
        port: cfg.get<number>('DB_PORT', 5432),
        username: cfg.get('DB_USER'),
        password: cfg.get('DB_PASS'),
        database: cfg.get('DB_NAME', 'ems'),
        entities: [
          Transaction,              // read-only cross-service access
          ComplianceSnapshot,
          ServicePerformanceMetric,
          PssUtilizationSubmission,
        ],
        synchronize: false,
        migrationsRun: true,
      }),
      inject: [ConfigService],
    }),
    TypeOrmModule.forFeature([
      Transaction,
      ComplianceSnapshot,
      ServicePerformanceMetric,
      PssUtilizationSubmission,
    ]),
  ],
  providers: [SlaComputationService],
  exports: [SlaComputationService],
})
export class SlaAppModule {}


// ─────────────────────────────────────────────────────────────────────────────
// 4. AUDIT LOG SERVICE — AppModule
// ─────────────────────────────────────────────────────────────────────────────

import { HttpModule } from '@nestjs/axios';
import { AuditEvent } from './audit-log-service/src/entities/audit-event.entity';
import { AuditDispatchQueue } from './audit-log-service/src/entities/audit-dispatch-queue.entity';
import { AuditLogService } from './audit-log-service/src/modules/audit-log.service';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    HttpModule,
    TypeOrmModule.forRootAsync({
      useFactory: (cfg: ConfigService) => ({
        type: 'postgres',
        host: cfg.get('DB_HOST'),
        port: cfg.get<number>('DB_PORT', 5432),
        username: cfg.get('DB_USER'),
        password: cfg.get('DB_PASS'),
        database: cfg.get('DB_NAME', 'ems'),
        entities: [AuditEvent, AuditDispatchQueue],
        synchronize: false,
        migrationsRun: true,
      }),
      inject: [ConfigService],
    }),
    TypeOrmModule.forFeature([AuditEvent, AuditDispatchQueue]),
  ],
  providers: [AuditLogService],
  exports: [AuditLogService],
})
export class AuditLogAppModule {}

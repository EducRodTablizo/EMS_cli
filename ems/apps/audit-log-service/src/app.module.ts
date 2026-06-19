
// ─────────────────────────────────────────────────────────────────────────────
// 4. AUDIT LOG SERVICE — AppModule
// ─────────────────────────────────────────────────────────────────────────────

import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HttpModule } from '@nestjs/axios';
import { ScheduleModule } from '@nestjs/schedule';

import { AuditEvent } from './entities/audit-event.entity';
import { AuditDispatchQueue } from './entities/audit-dispatch-queue.entity';
import { AuditLogService } from './modules/audit-log.service';
import { AuditDispatchScheduler } from './modules/audit-dispatch.scheduler';
import { AuditController } from './controllers/audit.controller';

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
        entities: [AuditEvent, AuditDispatchQueue],
        synchronize: false,
        migrationsRun: false,
        logging: cfg.get('NODE_ENV') !== 'production',
        ssl: cfg.get('NODE_ENV') === 'production'
          ? { rejectUnauthorized: false }
          : false,
        // Larger pool — audit writes happen on every transaction action
        extra: { max: 20, idleTimeoutMillis: 30000 },
      }),
      inject: [ConfigService],
    }),

    TypeOrmModule.forFeature([AuditEvent, AuditDispatchQueue]),

    HttpModule,
    ScheduleModule.forRoot(),
  ],
  controllers: [AuditController],
  providers: [AuditLogService, AuditDispatchScheduler],
  exports: [AuditLogService],
})
export class AuditLogAppModule {}

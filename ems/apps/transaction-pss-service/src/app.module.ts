
// ─────────────────────────────────────────────────────────────────────────────
// 2. Transaction service module: handles transaction lifecycle, PSS queue management, and reference data caching
// ─────────────────────────────────────────────────────────────────────────────
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HttpModule } from '@nestjs/axios';
import { ScheduleModule } from '@nestjs/schedule';

import { Transaction } from './entities/transaction.entity';
import { PssQueue } from './entities/pss-queue.entity';
import { PssReferenceCache } from './entities/pss-reference-cache.entity';
import { TransactionService } from './modules/transaction.service';
import { PssQueueService } from './modules/pss-queue.service';
import { PssReferenceCacheService } from './modules/pss-reference-cache.service';
import { TransactionController } from './controllers/transaction.controller';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '../../.env',
    }),

    // ── TypeORM ───────────────────────────────────────────────────────────
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (cfg: ConfigService) => ({
        type: 'postgres',
        host: cfg.getOrThrow<string>('DB_HOST'),
        port: cfg.get<number>('DB_PORT', 5432),
        username: cfg.getOrThrow<string>('DB_USER'),
        password: cfg.getOrThrow<string>('DB_PASS'),
        database: cfg.get<string>('DB_NAME', 'ems'),
        entities: [Transaction, PssQueue, PssReferenceCache],
        synchronize: false,
        migrationsRun: false,
        logging: cfg.get('NODE_ENV') !== 'production',
        ssl: cfg.get('NODE_ENV') === 'production'
          ? { rejectUnauthorized: false }
          : false,
        extra: { max: 15, idleTimeoutMillis: 30000 },
      }),
      inject: [ConfigService],
    }),

    TypeOrmModule.forFeature([Transaction, PssQueue, PssReferenceCache]),

    HttpModule,

    // For @Cron() retry dispatcher and PSS reference refresh
    ScheduleModule.forRoot(),
  ],
  controllers: [TransactionController],
  providers: [TransactionService, PssQueueService, PssReferenceCacheService],
  exports: [TransactionService],
})
export class TransactionPssAppModule {}


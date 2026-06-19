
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


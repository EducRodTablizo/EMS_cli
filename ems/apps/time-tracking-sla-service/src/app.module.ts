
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


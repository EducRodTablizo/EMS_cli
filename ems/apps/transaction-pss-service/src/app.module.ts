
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

import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ProxyService } from './proxy.service';
import { TransactionProxyController } from './transaction-proxy.controller';
import { SlaProxyController } from './sla-proxy.controller';
import { AuditProxyController } from './audit-proxy.controller';
import { UserProxyController } from './user-proxy.controller';

/**
 * The API Gateway's Proxy Module.
 *
 * The gateway is the single entry-point the React frontend calls.
 * It validates the JWT, enforces office-scope, then forwards to the
 * appropriate downstream microservice over internal HTTP.
 *
 * Downstream URLs are kept internal (not exposed to the browser).
 */
@Module({
  imports: [
    ConfigModule,
    HttpModule.registerAsync({
      imports: [ConfigModule],
      useFactory: (cfg: ConfigService) => ({
        timeout: cfg.get<number>('PROXY_TIMEOUT_MS', 10_000),
        maxRedirects: 0,
      }),
      inject: [ConfigService],
    }),
  ],
  providers: [ProxyService],
  controllers: [
    TransactionProxyController,
    SlaProxyController,
    AuditProxyController,
    UserProxyController,
  ],
})
export class ProxyModule {}

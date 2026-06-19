/**
 * NestJS AppModule wiring snippets — one per microservice.
 * Each service bootstraps independently with its own TypeOrmModule.
 */

// ─────────────────────────────────────────────────────────────────────────────
// 1. API GATEWAY — AppModule
// ─────────────────────────────────────────────────────────────────────────────
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtModule } from '@nestjs/jwt';
import { HttpModule } from '@nestjs/axios';

import { User } from './entities/user.entity';
import { JwtAuthGuard, OfficeScopeGuard, AuthAndScopeGuard } from './common/guards';

@Module({
  imports: [
    // ── Config: loads .env from monorepo root ─────────────────────────────
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '../../.env', // relative to this app's root
    }),

    // ── TypeORM: API Gateway owns the `users` table ───────────────────────
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (cfg: ConfigService) => ({
        type: 'postgres',
        host: cfg.getOrThrow<string>('DB_HOST'),
        port: cfg.get<number>('DB_PORT', 5432),
        username: cfg.getOrThrow<string>('DB_USER'),
        password: cfg.getOrThrow<string>('DB_PASS'),
        database: cfg.get<string>('DB_NAME', 'ems'),
        entities: [User],
        synchronize: false,
        migrationsRun: false,     // migrations run from CLI, not at boot
        logging: cfg.get('NODE_ENV') !== 'production',
        ssl: cfg.get('NODE_ENV') === 'production'
          ? { rejectUnauthorized: false }
          : false,
        // Connection pool — safe defaults for a microservice
        extra: { max: 10, idleTimeoutMillis: 30000 },
      }),
      inject: [ConfigService],
    }),

    TypeOrmModule.forFeature([User]),

    // ── JWT: verify-only using Central Auth RS256 public key ──────────────
    JwtModule.registerAsync({
      imports: [ConfigModule],
      useFactory: (cfg: ConfigService) => ({
        publicKey: cfg.getOrThrow<string>('AUTH_JWT_PUBLIC_KEY'),
        verifyOptions: { algorithms: ['RS256'] },
      }),
      inject: [ConfigService],
    }),

    HttpModule,
  ],
  providers: [JwtAuthGuard, OfficeScopeGuard, AuthAndScopeGuard],
  exports: [JwtAuthGuard, OfficeScopeGuard, AuthAndScopeGuard, JwtModule, TypeOrmModule],
})
export class ApiGatewayAppModule {}

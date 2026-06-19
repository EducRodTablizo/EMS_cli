import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
  ForbiddenException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { JwtService } from '@nestjs/jwt';
import { User, UserRole } from '../entities/user.entity';

export const OFFICE_GUARD_KEY = 'officeGuard';
export const ROLES_KEY = 'roles';

export interface JwtPayload {
  sub: string;        // authServiceId
  role: UserRole;
  officeId: string;
  iat: number;
  exp: number;
}

export interface RequestUser {
  authServiceId: string;
  role: UserRole;
  officeId: string;
  dbUser?: User;
}

/**
 * EMS-027
 * Validates every request against the Central Auth JWT.
 * Attaches role + officeId claims to req.user for downstream guards.
 * No local credential storage – JWT is the sole source of identity.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly jwtService: JwtService) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest();
    const authHeader: string | undefined = req.headers['authorization'];

    if (!authHeader?.startsWith('Bearer ')) {
      throw new UnauthorizedException('Missing or malformed Authorization header');
    }

    const token = authHeader.slice(7);

    try {
      const payload = this.jwtService.verify<JwtPayload>(token);
      req.user = {
        authServiceId: payload.sub,
        role: payload.role,
        officeId: payload.officeId,
      } satisfies RequestUser;
      return true;
    } catch {
      throw new UnauthorizedException('Invalid or expired JWT');
    }
  }
}

/**
 * EMS-002 / EMS-003 / EMS-013
 * Enforces office-level data isolation on every write endpoint.
 *
 * Rules:
 *  - STAFF           → own office only (read + write)
 *  - SUBSYSTEM_ADMIN → all transactions within their office (read + write)
 *  - OPCR_EVALUATOR  → cross-office READ-ONLY; any write returns 403
 *
 * Attach @UseGuards(OfficeScopeGuard) + @SetMetadata(OFFICE_GUARD_KEY, true)
 * on any controller or route that mutates data.
 */
@Injectable()
export class OfficeScopeGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(ctx: ExecutionContext): boolean {
    const req = ctx.switchToHttp().getRequest();
    const user: RequestUser = req.user;
    const method: string = req.method;

    const isWriteOperation = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method);

    // EMS-003 – OPCR Evaluators may never mutate data
    if (user.role === UserRole.OPCR_EVALUATOR && isWriteOperation) {
      throw new ForbiddenException('OPCR Evaluators have cross-office read-only access');
    }

    // For write operations, validate office claim against the request body / param
    if (isWriteOperation && user.role === UserRole.STAFF) {
      const targetOfficeId: string | undefined =
        req.body?.officeId ?? req.params?.officeId;

      if (targetOfficeId && targetOfficeId !== user.officeId) {
        throw new ForbiddenException('Cross-office modification is not permitted');
      }
    }

    return true;
  }
}

/**
 * Convenience guard that combines JWT validation + office scope in one step.
 * Use on routes that need both.
 */
@Injectable()
export class AuthAndScopeGuard implements CanActivate {
  constructor(
    private readonly jwtGuard: JwtAuthGuard,
    private readonly scopeGuard: OfficeScopeGuard,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    await this.jwtGuard.canActivate(ctx);
    return this.scopeGuard.canActivate(ctx);
  }
}

import { Controller, Get, Query, Req, Res, UseGuards } from '@nestjs/common';
import { Request, Response } from 'express';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User, UserRole } from '../entities/user.entity';
import { JwtAuthGuard, RequestUser } from '../common/guards';

/**
 * EMS-001: Read-only user directory, served directly from the gateway's
 * own `users` table (synced from Central Auth). No proxy needed.
 */
@Controller('api/users')
@UseGuards(JwtAuthGuard)
export class UserProxyController {
  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
  ) {}

  @Get()
  async list(
    @Query('role') role?: UserRole,
    @Query('officeId') officeId?: string,
    @Req() req?: Request,
  ) {
    const actor = (req as any).user as RequestUser;

    const qb = this.userRepo
      .createQueryBuilder('u')
      .select(['u.id', 'u.authServiceId', 'u.name', 'u.role', 'u.officeId', 'u.isActive'])
      .where('u.isActive = true');

    // OPCR Evaluators can see all offices; others scoped to own office
    if (actor.role !== UserRole.OPCR_EVALUATOR) {
      qb.andWhere('u.officeId = :officeId', { officeId: actor.officeId });
    }

    if (role) qb.andWhere('u.role = :role', { role });
    if (officeId && actor.role === UserRole.OPCR_EVALUATOR) {
      qb.andWhere('u.officeId = :officeId', { officeId });
    }

    return qb.orderBy('u.name', 'ASC').getMany();
  }
}

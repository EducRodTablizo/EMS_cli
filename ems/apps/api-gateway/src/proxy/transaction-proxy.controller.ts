import {
  Controller, Get, Post, Patch,
  Param, Query, Body, Req, Res,
  UseGuards, HttpCode, HttpStatus,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { ProxyService } from './proxy.service';
import { JwtAuthGuard, OfficeScopeGuard } from '../common/guards';

/**
 * Proxy routes for Transaction & PSS Service.
 * All routes are protected by JwtAuthGuard + OfficeScopeGuard.
 * The gateway validates the JWT; the downstream service trusts the
 * forwarded Authorization header for its own guard checks.
 */
@Controller('api/transactions')
@UseGuards(JwtAuthGuard, OfficeScopeGuard)
export class TransactionProxyController {
  constructor(private readonly proxy: ProxyService) {}

  /** EMS-013/014: List transactions (office-scoped by downstream) */
  @Get()
  list(@Req() req: Request, @Res() res: Response) {
    return this.proxy.forward(req, res, 'transaction', '/transactions');
  }

  /** EMS-004: Create transaction */
  @Post()
  create(@Req() req: Request, @Res() res: Response) {
    return this.proxy.forward(req, res, 'transaction', '/transactions');
  }

  /** Get single transaction */
  @Get(':id')
  getOne(@Param('id') id: string, @Req() req: Request, @Res() res: Response) {
    return this.proxy.forward(req, res, 'transaction', `/transactions/${id}`);
  }

  /** EMS-006: Status update (PENDING → IN_PROGRESS → COMPLETED) */
  @Patch(':id/status')
  updateStatus(@Param('id') id: string, @Req() req: Request, @Res() res: Response) {
    return this.proxy.forward(req, res, 'transaction', `/transactions/${id}/status`);
  }

  /** EMS-007: Documentary status update */
  @Patch(':id/documentary-status')
  updateDocStatus(@Param('id') id: string, @Req() req: Request, @Res() res: Response) {
    return this.proxy.forward(req, res, 'transaction', `/transactions/${id}/documentary-status`);
  }

  /** EMS-005: Assign staff */
  @Patch(':id/assign')
  assign(@Param('id') id: string, @Req() req: Request, @Res() res: Response) {
    return this.proxy.forward(req, res, 'transaction', `/transactions/${id}/assign`);
  }
}

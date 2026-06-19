import {
  Controller, Get, Param, Query, Req, Res, UseGuards,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { ProxyService } from './proxy.service';
import { JwtAuthGuard } from '../common/guards';

// ── SLA Service Proxy ──────────────────────────────────────────────────────

@Controller('api/sla')
@UseGuards(JwtAuthGuard)
export class SlaProxyController {
  constructor(private readonly proxy: ProxyService) {}

  /** EMS-016: Compliance rate for an office + period */
  @Get('compliance/:officeId')
  compliance(@Param('officeId') officeId: string, @Req() req: Request, @Res() res: Response) {
    return this.proxy.forward(req, res, 'sla', `/sla/compliance/${officeId}`);
  }

  /** EMS-017: Per-service metrics table */
  @Get('metrics/:officeId')
  metrics(@Param('officeId') officeId: string, @Req() req: Request, @Res() res: Response) {
    return this.proxy.forward(req, res, 'sla', `/sla/metrics/${officeId}`);
  }

  /** EMS-019: Historical trend */
  @Get('trend/:officeId/:serviceId')
  trend(
    @Param('officeId') officeId: string,
    @Param('serviceId') serviceId: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    return this.proxy.forward(req, res, 'sla', `/sla/trend/${officeId}/${serviceId}`);
  }

  /** EMS-012/028B: Pending computation count */
  @Get('pending-count/:officeId')
  pendingCount(@Param('officeId') officeId: string, @Req() req: Request, @Res() res: Response) {
    return this.proxy.forward(req, res, 'sla', `/sla/pending-count/${officeId}`);
  }
}

// ── Audit Log Service Proxy ────────────────────────────────────────────────

@Controller('api/audit')
@UseGuards(JwtAuthGuard)
export class AuditProxyController {
  constructor(private readonly proxy: ProxyService) {}

  /** EMS-015: Audit timeline for a transaction */
  @Get('transaction/:transactionId')
  byTransaction(@Param('transactionId') id: string, @Req() req: Request, @Res() res: Response) {
    return this.proxy.forward(req, res, 'audit', `/audit/transaction/${id}`);
  }

  /** EMS-026: Office-scoped audit log with filters */
  @Get('office/:officeId')
  byOffice(@Param('officeId') officeId: string, @Req() req: Request, @Res() res: Response) {
    return this.proxy.forward(req, res, 'audit', `/audit/office/${officeId}`);
  }
}

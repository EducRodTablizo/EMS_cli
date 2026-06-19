import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { AuditLogService } from './audit-log.service';

/**
 * EMS-030
 * Runs the dispatch retry loop every 30 seconds.
 * Picks up PENDING and overdue RETRYING entries from audit_dispatch_queue
 * and attempts to POST them to the Admin System ingestion endpoint.
 */
@Injectable()
export class AuditDispatchScheduler {
  private readonly logger = new Logger(AuditDispatchScheduler.name);

  constructor(private readonly auditService: AuditLogService) {}

  @Cron('*/30 * * * * *') // every 30 seconds
  async runDispatch() {
    try {
      await this.auditService.dispatchNext();
    } catch (err: any) {
      this.logger.error(`AuditDispatchScheduler error: ${err.message}`);
    }
  }
}

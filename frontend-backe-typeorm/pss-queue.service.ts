import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, LessThanOrEqual } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { PssQueue, PssQueueStatus } from '../entities/pss-queue.entity';
import { Transaction, ComplianceResult } from '../entities/transaction.entity';

const BATCH_SIZE = 50; // EMS-028B: batches of up to 50

@Injectable()
export class PssQueueService implements OnModuleInit {
  private readonly logger = new Logger(PssQueueService.name);
  private readonly pssQueueUrl: string;

  constructor(
    @InjectRepository(PssQueue)
    private readonly queueRepo: Repository<PssQueue>,
    @InjectRepository(Transaction)
    private readonly txRepo: Repository<Transaction>,
    private readonly httpService: HttpService,
    private readonly cfg: ConfigService,
  ) {
    this.pssQueueUrl = this.cfg.getOrThrow<string>('PSS_SLA_QUEUE_URL');
  }

  async onModuleInit() {
    // On startup, attempt to flush any QUEUED entries left from before restart
    await this.processQueue();
  }

  /**
   * EMS-028B: Run every 30 seconds. Picks up QUEUED entries and retries them
   * against PSS in batches of 50 until the queue is empty.
   */
  @Cron(CronExpression.EVERY_30_SECONDS)
  async processQueue(): Promise<void> {
    const pending = await this.queueRepo.find({
      where: { status: PssQueueStatus.QUEUED },
      order: { createdAt: 'ASC' },
      take: BATCH_SIZE,
    });

    if (pending.length === 0) return;
    this.logger.log(`PSS retry: processing ${pending.length} queued entries`);

    for (const entry of pending) {
      await this.submitToPss(entry);
    }
  }

  private async submitToPss(entry: PssQueue): Promise<void> {
    try {
      await this.queueRepo.update(entry.id, {
        status: PssQueueStatus.SUBMITTED,
        lastAttemptAt: new Date(),
        attemptCount: () => '"attemptCount" + 1',
      });

      // EMS-028A payload: raw timestamps only, NO pre-computed duration
      const payload = {
        transactionId: entry.transactionId,
        serviceId: entry.serviceId,
        officeId: entry.officeId,
        timeIn: entry.timeIn.toISOString(),
        timeOut: entry.timeOut.toISOString(),
      };

      const response = await this.httpService.axiosRef.post(
        this.pssQueueUrl,
        payload,
        { timeout: 10_000 },
      );

      // PSS returns { complianceResult, computedDurationDays }
      const { complianceResult, computedDurationDays } = response.data;

      // Store immutably on the transaction record
      await this.txRepo.update(entry.transactionId, {
        complianceResult: complianceResult as ComplianceResult,
        pssComputedDurationDays: String(computedDurationDays),
        pssRespondedAt: new Date(),
      });

      await this.queueRepo.update(entry.id, {
        status: PssQueueStatus.RESOLVED,
        resolvedAt: new Date(),
      });

      this.logger.log(
        `PSS result stored: tx=${entry.transactionId} result=${complianceResult}`,
      );
    } catch (err: any) {
      this.logger.warn(
        `PSS submission failed for tx=${entry.transactionId}: ${err.message}`,
      );

      // Revert to QUEUED so the next cron picks it up
      await this.queueRepo.update(entry.id, {
        status: PssQueueStatus.QUEUED,
        lastError: err.message,
      });
    }
  }
}

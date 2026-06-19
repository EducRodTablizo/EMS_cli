import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, LessThanOrEqual, Repository } from 'typeorm';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { AuditEvent, AuditActionType } from '../entities/audit-event.entity';
import {
  AuditDispatchQueue,
  DispatchStatus,
} from '../entities/audit-dispatch-queue.entity';

export interface LogEventDto {
  actionType: AuditActionType;
  actorAuthId: string;
  actorName: string;
  actorRole: string;
  targetTransactionId?: string;
  officeId: string;
  oldValue?: string;
  newValue?: string;
  remarks?: string;
  ipAddress?: string;
}

const MAX_RETRIES = 3;
const BACKOFF_SECONDS = [30, 120]; // delays for attempt 2 and 3

@Injectable()
export class AuditLogService {
  private readonly logger = new Logger(AuditLogService.name);
  private readonly adminSystemUrl: string;

  constructor(
    @InjectRepository(AuditEvent)
    private readonly eventRepo: Repository<AuditEvent>,
    @InjectRepository(AuditDispatchQueue)
    private readonly queueRepo: Repository<AuditDispatchQueue>,
    private readonly dataSource: DataSource,
    private readonly httpService: HttpService,
    private readonly config: ConfigService,
  ) {
    this.adminSystemUrl = this.config.getOrThrow<string>('ADMIN_SYSTEM_AUDIT_URL');
  }

  // ── EMS-024: Append-only local log entry ─────────────────────────────────

  /**
   * Write an audit record and enqueue the async dispatch to the Admin System.
   * This method is called inside service-layer transactions; it NEVER throws –
   * a logging failure must never break the primary operation.
   */
  async log(dto: LogEventDto): Promise<void> {
    try {
      await this.dataSource.transaction(async (em) => {
        const event = em.create(AuditEvent, {
          actionType: dto.actionType,
          actorAuthId: dto.actorAuthId,
          actorName: dto.actorName,
          actorRole: dto.actorRole,
          targetTransactionId: dto.targetTransactionId ?? null,
          officeId: dto.officeId,
          oldValue: dto.oldValue ?? null,
          newValue: dto.newValue ?? null,
          remarks: dto.remarks ?? null,
          ipAddress: dto.ipAddress ?? null,
          subsystem: 'EMS',
        });

        const saved = await em.save(event);

        // Enqueue fire-and-forget dispatch (EMS-030)
        await em.save(
          em.create(AuditDispatchQueue, {
            auditEventId: saved.id,
            payload: this.buildPayload(saved),
            status: DispatchStatus.PENDING,
            nextRetryAt: null, // dispatch immediately on first try
          }),
        );
      });

      // Kick off immediate dispatch without awaiting
      this.dispatchNext().catch((err) =>
        this.logger.warn(`Immediate dispatch failed: ${err.message}`),
      );
    } catch (err) {
      // Logging must never surface to the caller
      this.logger.error('AuditLogService.log failed silently', err);
    }
  }

  // ── EMS-030: Fire-and-forget dispatcher ──────────────────────────────────

  /**
   * Called immediately after log() and on a scheduled interval (e.g. every 30 s).
   * Picks up PENDING entries and entries whose nextRetryAt has passed.
   */
  async dispatchNext(): Promise<void> {
    const due = await this.queueRepo.find({
      where: [
        { status: DispatchStatus.PENDING },
        {
          status: DispatchStatus.RETRYING,
          nextRetryAt: LessThanOrEqual(new Date()),
        },
      ],
      take: 50,
      order: { createdAt: 'ASC' },
    });

    for (const entry of due) {
      try {
        await this.httpService.axiosRef.post(this.adminSystemUrl, entry.payload, {
          timeout: 5000,
        });

        await this.queueRepo.update(entry.id, {
          status: DispatchStatus.DONE,
          isDispatched: true,
        } as any);

        await this.eventRepo.update(entry.auditEventId, {
          isDispatched: true,
          dispatchAttempts: entry.attemptCount + 1,
          lastDispatchAttemptAt: new Date(),
        } as any);
      } catch (err: any) {
        const attempts = entry.attemptCount + 1;

        if (attempts >= MAX_RETRIES) {
          // EMS-030: log persistent failure locally for admin visibility
          await this.queueRepo.update(entry.id, {
            status: DispatchStatus.DEAD,
            attemptCount: attempts,
            lastError: err.message,
            lastDispatchAttemptAt: new Date(),
          } as any);

          await this.eventRepo.update(entry.auditEventId, {
            dispatchAttempts: attempts,
            dispatchError: err.message,
            lastDispatchAttemptAt: new Date(),
          } as any);

          this.logger.error(
            `Audit dispatch DEAD after ${attempts} attempts: auditEventId=${entry.auditEventId}`,
          );
        } else {
          const backoffSecs = BACKOFF_SECONDS[attempts - 1] ?? 120;
          const nextRetry = new Date(Date.now() + backoffSecs * 1000);

          await this.queueRepo.update(entry.id, {
            status: DispatchStatus.RETRYING,
            attemptCount: attempts,
            lastError: err.message,
            nextRetryAt: nextRetry,
          } as any);
        }
      }
    }
  }

  // ── EMS-026: Read-only audit log queries ─────────────────────────────────

  async findByTransaction(transactionId: string): Promise<AuditEvent[]> {
    return this.eventRepo.find({
      where: { targetTransactionId: transactionId },
      order: { occurredAt: 'ASC' },
    });
  }

  async findByOffice(
    officeId: string,
    filters: {
      from?: Date;
      to?: Date;
      actionType?: AuditActionType;
      actorAuthId?: string;
      transactionId?: string;
    },
  ): Promise<AuditEvent[]> {
    const qb = this.eventRepo
      .createQueryBuilder('e')
      .where('e.officeId = :officeId', { officeId })
      .orderBy('e.occurredAt', 'DESC');

    if (filters.from) qb.andWhere('e.occurredAt >= :from', { from: filters.from });
    if (filters.to)   qb.andWhere('e.occurredAt <= :to',   { to: filters.to });
    if (filters.actionType) qb.andWhere('e.actionType = :at', { at: filters.actionType });
    if (filters.actorAuthId) qb.andWhere('e.actorAuthId = :actor', { actor: filters.actorAuthId });
    if (filters.transactionId) qb.andWhere('e.targetTransactionId = :tid', { tid: filters.transactionId });

    return qb.getMany();
  }

  // ── Internal helpers ──────────────────────────────────────────────────────

  private buildPayload(event: AuditEvent): Record<string, unknown> {
    return {
      subsystem: 'EMS',
      eventId: event.id,
      actionType: event.actionType,
      actor: {
        authId: event.actorAuthId,
        name: event.actorName,
        role: event.actorRole,
      },
      targetEntityId: event.targetTransactionId,
      officeId: event.officeId,
      oldValue: event.oldValue,
      newValue: event.newValue,
      remarks: event.remarks,
      ipAddress: event.ipAddress,
      occurredAt: event.occurredAt.toISOString(),
    };
  }
}

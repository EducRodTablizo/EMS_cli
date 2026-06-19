import {
  Injectable,
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import {
  Transaction,
  TransactionStatus,
  DocumentaryStatus,
  ComplianceResult,
} from '../entities/transaction.entity';
import { PssQueue } from '../entities/pss-queue.entity';
import { RequestUser } from '../../api-gateway/src/common/guards';

// ── DTOs ─────────────────────────────────────────────────────────────────────

export interface CreateTransactionDto {
  serviceId: string;
  serviceName: string;
  intakeData: Record<string, unknown>;
}

export interface UpdateStatusDto {
  newStatus: TransactionStatus;
}

export interface UpdateDocumentaryStatusDto {
  newDocumentaryStatus: DocumentaryStatus;
  remarks?: string;
}

export interface AssignStaffDto {
  staffId: string;
  staffName: string;
}

@Injectable()
export class TransactionService {
  constructor(
    @InjectRepository(Transaction)
    private readonly txRepo: Repository<Transaction>,
    @InjectRepository(PssQueue)
    private readonly queueRepo: Repository<PssQueue>,
    private readonly dataSource: DataSource,
  ) {}

  // ── EMS-004: Create transaction with auto time-in ─────────────────────────

  async create(dto: CreateTransactionDto, actor: RequestUser): Promise<Transaction> {
    return this.dataSource.transaction(async (em) => {
      const tx = em.create(Transaction, {
        serviceId: dto.serviceId,
        serviceName: dto.serviceName,
        officeId: actor.officeId,
        timeIn: new Date(),          // server-side; never supplied by caller
        status: TransactionStatus.PENDING,
        documentaryStatus: DocumentaryStatus.COMPLETE,
        complianceResult: ComplianceResult.PENDING_COMPUTATION,
        intakeData: dto.intakeData,
        createdByAuthId: actor.authServiceId,
      });
      return em.save(tx);
      // Audit event dispatched by AuditInterceptor (see audit-log-service)
    });
  }

  // ── EMS-006: Forward-only status lifecycle ────────────────────────────────

  async updateStatus(
    id: string,
    dto: UpdateStatusDto,
    actor: RequestUser,
  ): Promise<Transaction> {
    return this.dataSource.transaction(async (em) => {
      const tx = await em.findOneOrFail(Transaction, { where: { id } });

      this.assertNotImmutable(tx);
      this.assertSameOffice(tx, actor);
      this.assertForwardStatusMove(tx.status, dto.newStatus);

      tx.status = dto.newStatus;

      // EMS-008: auto-record time-out atomically on COMPLETED
      if (dto.newStatus === TransactionStatus.COMPLETED) {
        tx.timeOut = new Date();
        tx.isImmutable = true;         // EMS-025

        // Resume SLA clock if currently paused
        if (tx.slaPausedAt) {
          tx.slaExcludedSeconds +=
            Math.floor((tx.timeOut.getTime() - tx.slaPausedAt.getTime()) / 1000);
          tx.slaPausedAt = null;
        }

        await em.save(tx);

        // EMS-028A: enqueue raw timestamps for PSS (no pre-computed duration)
        await em.save(
          em.create(PssQueue, {
            transactionId: tx.id,
            serviceId: tx.serviceId,
            officeId: tx.officeId,
            timeIn: tx.timeIn,
            timeOut: tx.timeOut,
          }),
        );
      } else {
        await em.save(tx);
      }

      return tx;
    });
  }

  // ── EMS-007: Documentary status with SLA pause/resume ────────────────────

  async updateDocumentaryStatus(
    id: string,
    dto: UpdateDocumentaryStatusDto,
    actor: RequestUser,
  ): Promise<Transaction> {
    return this.dataSource.transaction(async (em) => {
      const tx = await em.findOneOrFail(Transaction, { where: { id } });

      this.assertNotImmutable(tx);
      this.assertSameOffice(tx, actor);

      const previous = tx.documentaryStatus;
      tx.documentaryStatus = dto.newDocumentaryStatus;
      const now = new Date();

      // Pause SLA clock when moving to INCOMPLETE
      if (
        dto.newDocumentaryStatus === DocumentaryStatus.INCOMPLETE &&
        !tx.slaPausedAt
      ) {
        tx.slaPausedAt = now;
      }

      // Resume SLA clock when resolving from INCOMPLETE
      if (
        previous === DocumentaryStatus.INCOMPLETE &&
        dto.newDocumentaryStatus !== DocumentaryStatus.INCOMPLETE &&
        tx.slaPausedAt
      ) {
        tx.slaExcludedSeconds +=
          Math.floor((now.getTime() - tx.slaPausedAt.getTime()) / 1000);
        tx.slaPausedAt = null;
      }

      return em.save(tx);
    });
  }

  // ── EMS-005: Assign / reassign staff ─────────────────────────────────────

  async assignStaff(
    id: string,
    dto: AssignStaffDto,
    actor: RequestUser,
  ): Promise<Transaction> {
    return this.dataSource.transaction(async (em) => {
      const tx = await em.findOneOrFail(Transaction, { where: { id } });

      this.assertNotImmutable(tx);
      this.assertSameOffice(tx, actor);

      tx.assignedStaffId = dto.staffId;
      tx.assignedStaffName = dto.staffName;

      return em.save(tx);
    });
  }

  // ── EMS-028A: Store PSS compliance result (called by PSS callback) ────────

  async storePssResult(
    transactionId: string,
    complianceResult: ComplianceResult,
    computedDurationDays: string,
  ): Promise<void> {
    await this.dataSource.transaction(async (em) => {
      const tx = await em.findOneOrFail(Transaction, {
        where: { id: transactionId },
      });

      // Result is immutable once set – PSS is the sole authority
      tx.complianceResult = complianceResult;
      tx.pssComputedDurationDays = computedDurationDays;
      tx.pssRespondedAt = new Date();

      await em.save(tx);

      // Mark queue entry as resolved
      await em.update(
        PssQueue,
        { transactionId },
        { status: 'RESOLVED' as any, resolvedAt: new Date() },
      );
    });
  }

  // ── Guards ────────────────────────────────────────────────────────────────

  private assertNotImmutable(tx: Transaction): void {
    if (tx.isImmutable) {
      throw new ForbiddenException(
        `Transaction ${tx.id} is Completed and read-only (EMS-025)`,
      );
    }
  }

  private assertSameOffice(tx: Transaction, actor: RequestUser): void {
    if (tx.officeId !== actor.officeId) {
      throw new ForbiddenException(
        'Cross-office modification is not permitted (EMS-003)',
      );
    }
  }

  /** EMS-006: status can only move forward; COMPLETED is terminal */
  private assertForwardStatusMove(
    current: TransactionStatus,
    next: TransactionStatus,
  ): void {
    const order: Record<TransactionStatus, number> = {
      [TransactionStatus.PENDING]: 0,
      [TransactionStatus.IN_PROGRESS]: 1,
      [TransactionStatus.COMPLETED]: 2,
    };

    if (order[next] <= order[current]) {
      throw new BadRequestException(
        `Cannot move status from ${current} to ${next}. Only forward progression is allowed.`,
      );
    }
  }
}

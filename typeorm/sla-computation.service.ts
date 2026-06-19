import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository, Between } from 'typeorm';
import {
  ComplianceSnapshot,
  ServicePerformanceMetric,
  PeriodType,
} from '../entities/sla.entities';

// Read-only view of the Transaction table (owned by transaction-pss-service).
// In a monorepo this is a shared TypeORM entity; in a fully split deployment
// this service would consume a read replica or an internal gRPC/REST endpoint.
import { Transaction, ComplianceResult } from '../../transaction-pss-service/src/entities/transaction.entity';

export interface PeriodBounds {
  start: Date;
  end: Date;
  label: string;
  type: PeriodType;
}

@Injectable()
export class SlaComputationService {
  private readonly logger = new Logger(SlaComputationService.name);

  constructor(
    @InjectRepository(Transaction)
    private readonly txRepo: Repository<Transaction>,
    @InjectRepository(ComplianceSnapshot)
    private readonly snapshotRepo: Repository<ComplianceSnapshot>,
    @InjectRepository(ServicePerformanceMetric)
    private readonly metricsRepo: Repository<ServicePerformanceMetric>,
    private readonly dataSource: DataSource,
  ) {}

  // ── EMS-016: Compliance rate per office per period ────────────────────────

  async computeAndStoreOfficeCompliance(
    officeId: string,
    period: PeriodBounds,
  ): Promise<ComplianceSnapshot> {
    const completed = await this.txRepo.find({
      where: {
        officeId,
        timeIn: Between(period.start, period.end),
      },
      select: ['id', 'complianceResult'],
    });

    const total = completed.length;
    const compliant = completed.filter(
      (t) => t.complianceResult === ComplianceResult.COMPLIANT,
    ).length;
    const nonCompliant = completed.filter(
      (t) => t.complianceResult === ComplianceResult.NON_COMPLIANT,
    ).length;
    const pending = completed.filter(
      (t) => t.complianceResult === ComplianceResult.PENDING_COMPUTATION,
    ).length;

    const resolved = total - pending;
    const rate = resolved > 0 ? (compliant / resolved).toFixed(4) : null;

    const snapshot = await this.snapshotRepo.upsert(
      {
        officeId,
        periodType: period.type,
        periodLabel: period.label,
        periodStart: period.start,
        periodEnd: period.end,
        totalTransactions: total,
        compliantCount: compliant,
        nonCompliantCount: nonCompliant,
        pendingComputationCount: pending,
        complianceRate: rate,
      },
      ['officeId', 'periodType', 'periodLabel'],
    );

    return this.snapshotRepo.findOneOrFail({
      where: { officeId, periodType: period.type, periodLabel: period.label },
    });
  }

  // ── EMS-017: Per-service metrics ─────────────────────────────────────────

  async computeAndStoreServiceMetrics(
    officeId: string,
    period: PeriodBounds,
  ): Promise<ServicePerformanceMetric[]> {
    // Pull completed transactions with all fields needed for local duration calc
    const transactions = await this.txRepo
      .createQueryBuilder('tx')
      .select([
        'tx.serviceId',
        'tx.serviceName',
        'tx.complianceResult',
        'tx.timeIn',
        'tx.timeOut',
        'tx.slaExcludedSeconds',
      ])
      .where('tx.officeId = :officeId', { officeId })
      .andWhere('tx.timeIn BETWEEN :start AND :end', {
        start: period.start,
        end: period.end,
      })
      .andWhere('tx.timeOut IS NOT NULL')
      .getMany();

    // Group by serviceId
    const grouped = new Map<
      string,
      { serviceName: string; rows: Transaction[] }
    >();

    for (const tx of transactions) {
      if (!grouped.has(tx.serviceId)) {
        grouped.set(tx.serviceId, { serviceName: tx.serviceName, rows: [] });
      }
      grouped.get(tx.serviceId)!.rows.push(tx);
    }

    const saved: ServicePerformanceMetric[] = [];

    for (const [serviceId, { serviceName, rows }] of grouped) {
      const total = rows.length;
      const compliant = rows.filter(
        (r) => r.complianceResult === ComplianceResult.COMPLIANT,
      ).length;
      const nonCompliant = rows.filter(
        (r) => r.complianceResult === ComplianceResult.NON_COMPLIANT,
      ).length;
      const pendingRows = rows.filter(
        (r) => r.complianceResult === ComplianceResult.PENDING_COMPUTATION,
      ).length;
      const resolved = total - pendingRows;

      // Local duration calc: excludes slaExcludedSeconds (documentary pauses)
      const totalSeconds = rows.reduce((acc, r) => {
        if (!r.timeOut) return acc;
        const raw = (r.timeOut.getTime() - r.timeIn.getTime()) / 1000;
        return acc + Math.max(0, raw - r.slaExcludedSeconds);
      }, 0);
      const avgSeconds = total > 0 ? (totalSeconds / total).toFixed(2) : null;
      const rate = resolved > 0 ? (compliant / resolved).toFixed(4) : null;

      await this.metricsRepo.upsert(
        {
          officeId,
          serviceId,
          serviceName,
          periodType: period.type,
          periodLabel: period.label,
          totalTransactions: total,
          compliantCount: compliant,
          nonCompliantCount: nonCompliant,
          pendingComputationCount: pendingRows,
          avgProcessingTimeSeconds: avgSeconds,
          complianceRate: rate,
        },
        ['officeId', 'serviceId', 'periodType', 'periodLabel'],
      );

      saved.push(
        await this.metricsRepo.findOneOrFail({
          where: {
            officeId,
            serviceId,
            periodType: period.type,
            periodLabel: period.label,
          },
        }),
      );
    }

    return saved;
  }

  // ── EMS-019: Historical trend data for multiple periods ───────────────────

  async getHistoricalTrend(
    officeId: string,
    serviceId: string,
    periodLabels: string[],
  ): Promise<ServicePerformanceMetric[]> {
    return this.metricsRepo
      .createQueryBuilder('m')
      .where('m.officeId = :officeId', { officeId })
      .andWhere('m.serviceId = :serviceId', { serviceId })
      .andWhere('m.periodLabel IN (:...labels)', { labels: periodLabels })
      .orderBy('m.periodLabel', 'ASC')
      .getMany();
  }

  // ── Pending Computation count (EMS-012 / EMS-028B dashboard badge) ────────

  async getPendingComputationCount(officeId: string): Promise<number> {
    return this.txRepo.count({
      where: {
        officeId,
        complianceResult: ComplianceResult.PENDING_COMPUTATION,
      },
    });
  }
}

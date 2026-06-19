import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum PeriodType {
  DAILY = 'DAILY',
  WEEKLY = 'WEEKLY',
  MONTHLY = 'MONTHLY',
  QUARTERLY = 'QUARTERLY',
}

/**
 * EMS-016 / EMS-019
 *
 * Persisted compliance-rate snapshot per office per period.
 *
 * Written by the compliance aggregation job at the close of each period
 * (and on-demand for current period). Used by the trend analysis feature
 * (EMS-019) and the quarterly report generator (EMS-022) so that historical
 * rates are available without re-scanning raw transaction records.
 *
 * All compliance figures are derived from PSS-returned results – never
 * locally computed SLA comparisons.
 */
@Entity('compliance_snapshots')
@Index(['officeId', 'periodType', 'periodLabel'], { unique: true })
export class ComplianceSnapshot {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  @Index()
  officeId: string;

  @Column({ type: 'enum', enum: PeriodType })
  periodType: PeriodType;

  /**
   * Human-readable period label, e.g. '2026-Q1', '2026-04', '2026-04-15'.
   * Used as a stable key for trend comparisons.
   */
  @Column()
  @Index()
  periodLabel: string;

  @Column({ type: 'date' })
  periodStart: Date;

  @Column({ type: 'date' })
  periodEnd: Date;

  @Column({ type: 'int', default: 0 })
  totalTransactions: number;

  @Column({ type: 'int', default: 0 })
  compliantCount: number;

  @Column({ type: 'int', default: 0 })
  nonCompliantCount: number;

  /** Transactions still awaiting PSS result at snapshot time */
  @Column({ type: 'int', default: 0 })
  pendingComputationCount: number;

  /**
   * complianceRate = compliantCount / (totalTransactions - pendingComputationCount)
   * Stored as a decimal string to avoid floating-point rounding.
   * Null if there are no resolved transactions in the period.
   */
  @Column({ type: 'decimal', precision: 5, scale: 4, nullable: true })
  complianceRate: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}

/**
 * EMS-017
 *
 * Per-service aggregated performance metrics for a given office + period.
 * Average processing time is computed locally from raw timestamps (not PSS).
 * Compliance rate is derived from PSS-returned results.
 *
 * Populated by the service-level aggregation job.
 * Consumed by the sortable metrics table on the dashboard (EMS-020).
 */
@Entity('service_performance_metrics')
@Index(['officeId', 'serviceId', 'periodType', 'periodLabel'], { unique: true })
export class ServicePerformanceMetric {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  @Index()
  officeId: string;

  @Column()
  @Index()
  serviceId: string;

  @Column()
  serviceName: string;

  @Column({ type: 'enum', enum: PeriodType })
  periodType: PeriodType;

  @Column()
  @Index()
  periodLabel: string;

  @Column({ type: 'int', default: 0 })
  totalTransactions: number;

  @Column({ type: 'int', default: 0 })
  compliantCount: number;

  @Column({ type: 'int', default: 0 })
  nonCompliantCount: number;

  @Column({ type: 'int', default: 0 })
  pendingComputationCount: number;

  /**
   * Average raw processing time in seconds, excluding SLA-paused periods.
   * Computed from local (timeOut - timeIn - slaExcludedSeconds).
   * Null if no completed transactions in period.
   */
  @Column({ type: 'decimal', precision: 14, scale: 2, nullable: true })
  avgProcessingTimeSeconds: string | null;

  /** PSS-derived compliance rate for this service in this period */
  @Column({ type: 'decimal', precision: 5, scale: 4, nullable: true })
  complianceRate: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}

/**
 * EMS-029
 *
 * Aggregated service utilization volume submitted to PSS quarterly.
 * Stores what was sent so audit and retry are possible.
 * No individual transaction records – only counts per service per period.
 */
@Entity('pss_utilization_submissions')
@Index(['officeId', 'periodLabel', 'serviceId'], { unique: true })
export class PssUtilizationSubmission {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  officeId: string;

  @Column()
  serviceId: string;

  @Column()
  serviceName: string;

  @Column()
  periodLabel: string;

  @Column({ type: 'int' })
  transactionCount: number;

  @Column({ type: 'timestamptz', nullable: true })
  submittedAt: Date | null;

  /** HTTP status returned by PSS on submission */
  @Column({ type: 'int', nullable: true })
  pssHttpStatus: number | null;

  @Column({ type: 'boolean', default: false })
  isSubmitted: boolean;

  /** Actor who triggered the on-demand or scheduled submission */
  @Column({ nullable: true })
  submittedByAuthId: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}

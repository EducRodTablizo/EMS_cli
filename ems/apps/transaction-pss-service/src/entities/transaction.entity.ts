import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  Check,
} from 'typeorm';

export enum TransactionStatus {
  PENDING = 'PENDING',
  IN_PROGRESS = 'IN_PROGRESS',
  COMPLETED = 'COMPLETED',
}

export enum DocumentaryStatus {
  COMPLETE = 'COMPLETE',
  INCOMPLETE = 'INCOMPLETE',
  FOR_COMPLIANCE = 'FOR_COMPLIANCE',
}

export enum ComplianceResult {
  COMPLIANT = 'COMPLIANT',
  NON_COMPLIANT = 'NON_COMPLIANT',
  PENDING_COMPUTATION = 'PENDING_COMPUTATION',
}

/**
 * EMS-004 / EMS-005 / EMS-006 / EMS-007
 * Core service transaction record.
 *
 * Lifecycle:
 *   PENDING → IN_PROGRESS → COMPLETED  (forward-only, EMS-006)
 *   Time-in auto-recorded on creation  (EMS-004)
 *   Time-out auto-recorded on COMPLETED (EMS-008)
 *   complianceResult populated by PSS  (EMS-009 / EMS-028A)
 *   isImmutable set true on COMPLETED  (EMS-025)
 */
@Entity('transactions')
@Index(['officeId', 'status'])
@Index(['officeId', 'complianceResult'])
@Index(['serviceId', 'officeId'])
@Index(['assignedStaffId'])
@Check(`"status" IN ('PENDING','IN_PROGRESS','COMPLETED')`)
export class Transaction {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** Populated from PSS Reference API catalogue – EMS-028C */
  @Column()
  @Index()
  serviceId: string;

  @Column()
  serviceName: string;

  /** JWT office claim of the creating staff member */
  @Column()
  @Index()
  officeId: string;

  // ── Status ──────────────────────────────────────────────────────────────────

  @Column({ type: 'enum', enum: TransactionStatus, default: TransactionStatus.PENDING })
  status: TransactionStatus;

  @Column({ type: 'enum', enum: DocumentaryStatus, default: DocumentaryStatus.COMPLETE })
  documentaryStatus: DocumentaryStatus;

  // ── Timestamps (all server-side, never editable) ─────────────────────────

  /** EMS-004 – auto-set at creation; never manually entered */
  @Column({ type: 'timestamptz' })
  timeIn: Date;

  /** EMS-008 – auto-set atomically when status → COMPLETED; no override */
  @Column({ type: 'timestamptz', nullable: true })
  timeOut: Date | null;

  /**
   * EMS-007 – cumulative duration in seconds that SLA clock was paused
   * while documentaryStatus = INCOMPLETE.
   */
  @Column({ type: 'int', default: 0 })
  slaExcludedSeconds: number;

  /** Epoch of the most recent documentary-status pause start (null if not paused) */
  @Column({ type: 'timestamptz', nullable: true })
  slaPausedAt: Date | null;

  // ── PSS SLA Computation (EMS-009 / EMS-028A) ────────────────────────────

  /**
   * PSS-returned compliance result.
   * Defaults to PENDING_COMPUTATION; updated immutably by PSS callback.
   * Cannot be manually edited within EMS (EMS-011).
   */
  @Column({
    type: 'enum',
    enum: ComplianceResult,
    default: ComplianceResult.PENDING_COMPUTATION,
  })
  complianceResult: ComplianceResult;

  /**
   * PSS-computed duration in working days.
   * Null until PSS responds; not editable.
   */
  @Column({ type: 'decimal', precision: 10, scale: 4, nullable: true })
  pssComputedDurationDays: string | null;

  /** Timestamp when the PSS SLA payload was submitted */
  @Column({ type: 'timestamptz', nullable: true })
  pssSubmittedAt: Date | null;

  /** Timestamp when PSS returned the compliance result */
  @Column({ type: 'timestamptz', nullable: true })
  pssRespondedAt: Date | null;

  // ── Assignment ────────────────────────────────────────────────────────────

  /** EMS-005 – must belong to the same office */
  @Column({ nullable: true })
  assignedStaffId: string | null;

  @Column({ nullable: true })
  assignedStaffName: string | null;

  // ── Immutability flag (EMS-025) ───────────────────────────────────────────

  /**
   * Set to true the moment status → COMPLETED.
   * All write endpoints check this flag and return 403 if true.
   */
  @Column({ default: false })
  isImmutable: boolean;

  // ── Dynamic intake fields (EMS-028C schema) ───────────────────────────────

  /**
   * Service-specific intake data captured from the PSS-defined schema.
   * Stored as JSONB to accommodate varying field sets per service type.
   */
  @Column({ type: 'jsonb', default: {} })
  intakeData: Record<string, unknown>;

  /** Actor who created the transaction (authServiceId from JWT) */
  @Column()
  createdByAuthId: string;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}

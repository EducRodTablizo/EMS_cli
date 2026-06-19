import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

export enum AuditActionType {
  // Transaction lifecycle (EMS-006 / EMS-008)
  TRANSACTION_CREATED          = 'TRANSACTION_CREATED',
  TRANSACTION_STATUS_CHANGED   = 'TRANSACTION_STATUS_CHANGED',
  TRANSACTION_COMPLETED        = 'TRANSACTION_COMPLETED',

  // Assignment (EMS-005)
  TRANSACTION_ASSIGNED         = 'TRANSACTION_ASSIGNED',
  TRANSACTION_REASSIGNED       = 'TRANSACTION_REASSIGNED',

  // Documentary status (EMS-007)
  DOCUMENTARY_STATUS_CHANGED   = 'DOCUMENTARY_STATUS_CHANGED',

  // SLA / PSS (EMS-028A / EMS-028B)
  PSS_RESULT_RECEIVED          = 'PSS_RESULT_RECEIVED',
  PSS_SUBMISSION_QUEUED        = 'PSS_SUBMISSION_QUEUED',
  PSS_SUBMISSION_RETRIED       = 'PSS_SUBMISSION_RETRIED',

  // Utilization reporting (EMS-029)
  UTILIZATION_SUBMITTED        = 'UTILIZATION_SUBMITTED',

  // Exports (EMS-022 / EMS-023)
  REPORT_EXPORTED              = 'REPORT_EXPORTED',
  AUDIT_LOG_EXPORTED           = 'AUDIT_LOG_EXPORTED',

  // Access violations (EMS-002 / EMS-003)
  ACCESS_DENIED_401            = 'ACCESS_DENIED_401',
  ACCESS_DENIED_403            = 'ACCESS_DENIED_403',

  // External dispatch (EMS-030)
  AUDIT_DISPATCH_FAILED        = 'AUDIT_DISPATCH_FAILED',
}

/**
 * EMS-024 / EMS-025 / EMS-026 / EMS-030
 *
 * Append-only local audit log.
 *
 * Rules:
 *  - Records are NEVER deleted or modified (append-only table).
 *  - Every transaction write operation generates at least one entry.
 *  - After each write, the entry is also dispatched async to the
 *    Administrative & Records Management System (EMS-030).
 *  - Completed transactions are immediately read-only (isImmutable on
 *    Transaction); this table enforces that by never emitting update
 *    events for immutable transactions.
 *  - Visible to Subsystem Admins (scoped to officeId) and
 *    OPCR Evaluators (cross-office, read-only) via EMS-026.
 */
@Entity('audit_events')
@Index(['targetTransactionId', 'occurredAt'])
@Index(['officeId', 'occurredAt'])
@Index(['actorAuthId'])
@Index(['actionType'])
export class AuditEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'enum', enum: AuditActionType })
  actionType: AuditActionType;

  // ── Actor ─────────────────────────────────────────────────────────────────

  /** authServiceId extracted from the JWT at the time of the action */
  @Column()
  actorAuthId: string;

  @Column()
  actorName: string;

  @Column()
  actorRole: string;

  // ── Target ────────────────────────────────────────────────────────────────

  /** The transaction this event pertains to (null for non-transaction events) */
  @Column({ nullable: true })
  @Index()
  targetTransactionId: string | null;

  /** Office that owns the target entity */
  @Column()
  officeId: string;

  // ── Change detail ─────────────────────────────────────────────────────────

  /** Previous field value; null for create events */
  @Column({ type: 'text', nullable: true })
  oldValue: string | null;

  /** New field value */
  @Column({ type: 'text', nullable: true })
  newValue: string | null;

  @Column({ type: 'text', nullable: true })
  remarks: string | null;

  // ── Context ───────────────────────────────────────────────────────────────

  @Column({ nullable: true })
  ipAddress: string | null;

  /** Always 'EMS' – used by the Admin System to identify the source subsystem */
  @Column({ default: 'EMS' })
  subsystem: string;

  // ── External dispatch state (EMS-030) ─────────────────────────────────────

  @Column({ default: false })
  isDispatched: boolean;

  @Column({ type: 'int', default: 0 })
  dispatchAttempts: number;

  @Column({ type: 'timestamptz', nullable: true })
  lastDispatchAttemptAt: Date | null;

  @Column({ type: 'text', nullable: true })
  dispatchError: string | null;

  // ── Timestamp ─────────────────────────────────────────────────────────────

  /**
   * Server-side; set by the DB default. Immutable after insert.
   * Using CreateDateColumn instead of a mutable updatedAt to reflect
   * the append-only nature of this table.
   */
  @CreateDateColumn({ type: 'timestamptz' })
  @Index()
  occurredAt: Date;
}

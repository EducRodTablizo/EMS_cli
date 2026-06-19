import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum DispatchStatus {
  PENDING  = 'PENDING',
  RETRYING = 'RETRYING',
  DONE     = 'DONE',
  DEAD     = 'DEAD',   // exceeded max retries; visible to admins
}

/**
 * EMS-030
 *
 * Retry queue for failed fire-and-forget audit dispatches to the
 * Administrative & Records Management System.
 *
 * Strategy:
 *  - Attempt 1: immediate (fire-and-forget after each EMS action)
 *  - Attempt 2: +30 s
 *  - Attempt 3: +2 min
 *  - If attempt 3 fails → status = DEAD; logged locally for admin review.
 *
 * EMS is NEVER blocked by Admin System availability (EMS-030 AC 1).
 */
@Entity('audit_dispatch_queue')
@Index(['status', 'nextRetryAt'])
export class AuditDispatchQueue {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true })
  @Index()
  auditEventId: string;

  /** Full JSON payload to POST to the Admin System ingestion endpoint */
  @Column({ type: 'jsonb' })
  payload: Record<string, unknown>;

  @Column({ type: 'enum', enum: DispatchStatus, default: DispatchStatus.PENDING })
  status: DispatchStatus;

  @Column({ default: 0 })
  attemptCount: number;

  /** When the retry dispatcher should next attempt this record */
  @Column({ type: 'timestamptz', nullable: true })
  nextRetryAt: Date | null;

  @Column({ type: 'text', nullable: true })
  lastError: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}

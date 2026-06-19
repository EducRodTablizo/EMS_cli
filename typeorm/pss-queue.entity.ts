import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum PssQueueStatus {
  QUEUED = 'QUEUED',
  SUBMITTED = 'SUBMITTED',
  RESOLVED = 'RESOLVED',
  FAILED = 'FAILED',
}

/**
 * EMS-028A / EMS-028B
 *
 * Tracks every SLA submission payload destined for the PSS SLA
 * Computation Queue. Drives the Pending Computation retry dispatcher.
 *
 * On transaction completion:
 *  1. A record is inserted here with status = QUEUED.
 *  2. The async dispatcher attempts to POST to PSS.
 *  3a. If PSS responds → status = RESOLVED; result stored on Transaction.
 *  3b. If PSS offline  → status stays QUEUED; retry dispatcher picks it up.
 *
 * EMS-028B: on PSS reconnection, all QUEUED records are submitted in
 * batches of up to 50 (batchSize configurable).
 */
@Entity('pss_queue')
@Index(['status', 'createdAt'])
@Index(['transactionId'], { unique: true })
export class PssQueue {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true })
  @Index()
  transactionId: string;

  // ── Raw PSS payload (EMS-028A – no pre-computed duration) ────────────────

  @Column()
  serviceId: string;

  @Column()
  officeId: string;

  /** ISO 8601 */
  @Column({ type: 'timestamptz' })
  timeIn: Date;

  /** ISO 8601 */
  @Column({ type: 'timestamptz' })
  timeOut: Date;

  // ── Queue state ───────────────────────────────────────────────────────────

  @Column({ type: 'enum', enum: PssQueueStatus, default: PssQueueStatus.QUEUED })
  status: PssQueueStatus;

  @Column({ default: 0 })
  attemptCount: number;

  @Column({ type: 'timestamptz', nullable: true })
  lastAttemptAt: Date | null;

  /** HTTP status or error message from the most recent attempt */
  @Column({ type: 'text', nullable: true })
  lastError: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  resolvedAt: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}

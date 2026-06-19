import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum UserRole {
  STAFF = 'STAFF',
  SUBSYSTEM_ADMIN = 'SUBSYSTEM_ADMIN',
  OPCR_EVALUATOR = 'OPCR_EVALUATOR',
}

/**
 * EMS-001 / EMS-002
 * Read-only mirror of users synced from the Central Authentication Service.
 * No local credentials are stored; identity is always resolved via JWT claims.
 */
@Entity('users')
@Index(['officeId', 'role'])
export class User {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** Stable identifier issued by the Central Auth Service */
  @Column({ unique: true })
  @Index()
  authServiceId: string;

  @Column()
  name: string;

  @Column({ type: 'enum', enum: UserRole })
  role: UserRole;

  /** EMS-002 – JWT office claim; drives all data-scoping guards */
  @Column()
  @Index()
  officeId: string;

  @Column({ default: true })
  isActive: boolean;

  /** Last time this record was synced from Central Auth */
  @Column({ type: 'timestamptz', nullable: true })
  lastSyncedAt: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}

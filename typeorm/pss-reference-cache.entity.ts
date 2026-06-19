import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum PssRefType {
  SERVICE_CATALOGUE = 'SERVICE_CATALOGUE',   // per-office active service list
  INTAKE_SCHEMA    = 'INTAKE_SCHEMA',        // dynamic field schema per service
  WORKING_CALENDAR = 'WORKING_CALENDAR',     // working-day / holiday rules
  COMPLIANCE_THRESHOLDS = 'COMPLIANCE_THRESHOLDS',
}

/**
 * EMS-028C
 *
 * Local cache of all reference data fetched from the PSS Evaluation
 * Reference API. EMS reads from this table when PSS is unreachable;
 * a background job refreshes each entry on its configured interval:
 *
 *   SERVICE_CATALOGUE  → every 60 minutes
 *   INTAKE_SCHEMA      → every 60 minutes
 *   WORKING_CALENDAR   → every 24 hours
 *   COMPLIANCE_THRESHOLDS → every 24 hours
 *
 * EMS never modifies SLA rules or N/A flags – these are read-only from PSS.
 */
@Entity('pss_reference_cache')
@Index(['refType', 'refKey'], { unique: true })
export class PssReferenceCache {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'enum', enum: PssRefType })
  @Index()
  refType: PssRefType;

  /**
   * Discriminator within a refType.
   * Examples:
   *   SERVICE_CATALOGUE → officeId
   *   INTAKE_SCHEMA     → serviceId
   *   WORKING_CALENDAR  → officeId or 'global'
   */
  @Column()
  refKey: string;

  /** The raw JSON payload returned by the PSS Reference API */
  @Column({ type: 'jsonb' })
  payload: Record<string, unknown>;

  /** EMS-028C – N/A flags are properties of the PSS payload, never set here */
  @Column({ type: 'timestamptz' })
  fetchedAt: Date;

  /** Next scheduled refresh; used by the background job */
  @Column({ type: 'timestamptz' })
  refreshAfter: Date;

  /** Whether PSS was reachable on the last fetch attempt */
  @Column({ default: true })
  isPssReachable: boolean;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}

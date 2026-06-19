import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * EMS Initial Schema Migration
 * Creates all tables for the four services in dependency order.
 * Run once against the shared PostgreSQL database.
 */
export class EmsInitialSchema1700000000000 implements MigrationInterface {
  name = 'EmsInitialSchema1700000000000';

  public async up(qr: QueryRunner): Promise<void> {
    // ── 1. users (API Gateway) ────────────────────────────────────────────

    await qr.query(`
      CREATE TYPE user_role_enum AS ENUM ('STAFF', 'SUBSYSTEM_ADMIN', 'OPCR_EVALUATOR');

      CREATE TABLE users (
        id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "authServiceId" VARCHAR NOT NULL UNIQUE,
        name            VARCHAR NOT NULL,
        role            user_role_enum NOT NULL,
        "officeId"      VARCHAR NOT NULL,
        "isActive"      BOOLEAN NOT NULL DEFAULT TRUE,
        "lastSyncedAt"  TIMESTAMPTZ,
        "createdAt"     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        "updatedAt"     TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE INDEX idx_users_office_role ON users ("officeId", role);
      CREATE INDEX idx_users_auth_service_id ON users ("authServiceId");
    `);

    // ── 2. pss_reference_cache (Transaction & PSS Service) ───────────────

    await qr.query(`
      CREATE TYPE pss_ref_type_enum AS ENUM (
        'SERVICE_CATALOGUE', 'INTAKE_SCHEMA', 'WORKING_CALENDAR', 'COMPLIANCE_THRESHOLDS'
      );

      CREATE TABLE pss_reference_cache (
        id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "refType"        pss_ref_type_enum NOT NULL,
        "refKey"         VARCHAR NOT NULL,
        payload          JSONB NOT NULL,
        "fetchedAt"      TIMESTAMPTZ NOT NULL,
        "refreshAfter"   TIMESTAMPTZ NOT NULL,
        "isPssReachable" BOOLEAN NOT NULL DEFAULT TRUE,
        "createdAt"      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        "updatedAt"      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE ("refType", "refKey")
      );
    `);

    // ── 3. transactions (Transaction & PSS Service) ───────────────────────

    await qr.query(`
      CREATE TYPE transaction_status_enum AS ENUM ('PENDING', 'IN_PROGRESS', 'COMPLETED');
      CREATE TYPE documentary_status_enum AS ENUM ('COMPLETE', 'INCOMPLETE', 'FOR_COMPLIANCE');
      CREATE TYPE compliance_result_enum  AS ENUM ('COMPLIANT', 'NON_COMPLIANT', 'PENDING_COMPUTATION');

      CREATE TABLE transactions (
        id                        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "serviceId"               VARCHAR NOT NULL,
        "serviceName"             VARCHAR NOT NULL,
        "officeId"                VARCHAR NOT NULL,
        status                    transaction_status_enum NOT NULL DEFAULT 'PENDING',
        "documentaryStatus"       documentary_status_enum NOT NULL DEFAULT 'COMPLETE',
        "timeIn"                  TIMESTAMPTZ NOT NULL,
        "timeOut"                 TIMESTAMPTZ,
        "slaExcludedSeconds"      INTEGER NOT NULL DEFAULT 0,
        "slaPausedAt"             TIMESTAMPTZ,
        "complianceResult"        compliance_result_enum NOT NULL DEFAULT 'PENDING_COMPUTATION',
        "pssComputedDurationDays" DECIMAL(10,4),
        "pssSubmittedAt"          TIMESTAMPTZ,
        "pssRespondedAt"          TIMESTAMPTZ,
        "assignedStaffId"         VARCHAR,
        "assignedStaffName"       VARCHAR,
        "isImmutable"             BOOLEAN NOT NULL DEFAULT FALSE,
        "intakeData"              JSONB NOT NULL DEFAULT '{}',
        "createdByAuthId"         VARCHAR NOT NULL,
        "createdAt"               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        "updatedAt"               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT chk_status CHECK (status IN ('PENDING','IN_PROGRESS','COMPLETED'))
      );

      CREATE INDEX idx_tx_office_status   ON transactions ("officeId", status);
      CREATE INDEX idx_tx_office_result   ON transactions ("officeId", "complianceResult");
      CREATE INDEX idx_tx_service_office  ON transactions ("serviceId", "officeId");
      CREATE INDEX idx_tx_assigned_staff  ON transactions ("assignedStaffId");
    `);

    // ── 4. pss_queue (Transaction & PSS Service) ──────────────────────────

    await qr.query(`
      CREATE TYPE pss_queue_status_enum AS ENUM ('QUEUED', 'SUBMITTED', 'RESOLVED', 'FAILED');

      CREATE TABLE pss_queue (
        id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "transactionId"   UUID NOT NULL UNIQUE REFERENCES transactions(id),
        "serviceId"       VARCHAR NOT NULL,
        "officeId"        VARCHAR NOT NULL,
        "timeIn"          TIMESTAMPTZ NOT NULL,
        "timeOut"         TIMESTAMPTZ NOT NULL,
        status            pss_queue_status_enum NOT NULL DEFAULT 'QUEUED',
        "attemptCount"    INTEGER NOT NULL DEFAULT 0,
        "lastAttemptAt"   TIMESTAMPTZ,
        "lastError"       TEXT,
        "resolvedAt"      TIMESTAMPTZ,
        "createdAt"       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        "updatedAt"       TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE INDEX idx_pss_queue_status_created ON pss_queue (status, "createdAt");
    `);

    // ── 5. compliance_snapshots (SLA Service) ─────────────────────────────

    await qr.query(`
      CREATE TYPE period_type_enum AS ENUM ('DAILY', 'WEEKLY', 'MONTHLY', 'QUARTERLY');

      CREATE TABLE compliance_snapshots (
        id                        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "officeId"                VARCHAR NOT NULL,
        "periodType"              period_type_enum NOT NULL,
        "periodLabel"             VARCHAR NOT NULL,
        "periodStart"             DATE NOT NULL,
        "periodEnd"               DATE NOT NULL,
        "totalTransactions"       INTEGER NOT NULL DEFAULT 0,
        "compliantCount"          INTEGER NOT NULL DEFAULT 0,
        "nonCompliantCount"       INTEGER NOT NULL DEFAULT 0,
        "pendingComputationCount" INTEGER NOT NULL DEFAULT 0,
        "complianceRate"          DECIMAL(5,4),
        "createdAt"               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        "updatedAt"               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE ("officeId", "periodType", "periodLabel")
      );
    `);

    // ── 6. service_performance_metrics (SLA Service) ──────────────────────

    await qr.query(`
      CREATE TABLE service_performance_metrics (
        id                        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "officeId"                VARCHAR NOT NULL,
        "serviceId"               VARCHAR NOT NULL,
        "serviceName"             VARCHAR NOT NULL,
        "periodType"              period_type_enum NOT NULL,
        "periodLabel"             VARCHAR NOT NULL,
        "totalTransactions"       INTEGER NOT NULL DEFAULT 0,
        "compliantCount"          INTEGER NOT NULL DEFAULT 0,
        "nonCompliantCount"       INTEGER NOT NULL DEFAULT 0,
        "pendingComputationCount" INTEGER NOT NULL DEFAULT 0,
        "avgProcessingTimeSeconds" DECIMAL(14,2),
        "complianceRate"          DECIMAL(5,4),
        "createdAt"               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        "updatedAt"               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE ("officeId", "serviceId", "periodType", "periodLabel")
      );
    `);

    // ── 7. pss_utilization_submissions (SLA Service) ──────────────────────

    await qr.query(`
      CREATE TABLE pss_utilization_submissions (
        id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "officeId"           VARCHAR NOT NULL,
        "serviceId"          VARCHAR NOT NULL,
        "serviceName"        VARCHAR NOT NULL,
        "periodLabel"        VARCHAR NOT NULL,
        "transactionCount"   INTEGER NOT NULL,
        "submittedAt"        TIMESTAMPTZ,
        "pssHttpStatus"      INTEGER,
        "isSubmitted"        BOOLEAN NOT NULL DEFAULT FALSE,
        "submittedByAuthId"  VARCHAR,
        "createdAt"          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        "updatedAt"          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE ("officeId", "serviceId", "periodLabel")
      );
    `);

    // ── 8. audit_events (Audit Log Service) ──────────────────────────────

    await qr.query(`
      CREATE TYPE audit_action_type_enum AS ENUM (
        'TRANSACTION_CREATED',
        'TRANSACTION_STATUS_CHANGED',
        'TRANSACTION_COMPLETED',
        'TRANSACTION_ASSIGNED',
        'TRANSACTION_REASSIGNED',
        'DOCUMENTARY_STATUS_CHANGED',
        'PSS_RESULT_RECEIVED',
        'PSS_SUBMISSION_QUEUED',
        'PSS_SUBMISSION_RETRIED',
        'UTILIZATION_SUBMITTED',
        'REPORT_EXPORTED',
        'AUDIT_LOG_EXPORTED',
        'ACCESS_DENIED_401',
        'ACCESS_DENIED_403',
        'AUDIT_DISPATCH_FAILED'
      );

      CREATE TABLE audit_events (
        id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "actionType"          audit_action_type_enum NOT NULL,
        "actorAuthId"         VARCHAR NOT NULL,
        "actorName"           VARCHAR NOT NULL,
        "actorRole"           VARCHAR NOT NULL,
        "targetTransactionId" UUID,
        "officeId"            VARCHAR NOT NULL,
        "oldValue"            TEXT,
        "newValue"            TEXT,
        remarks               TEXT,
        "ipAddress"           VARCHAR,
        subsystem             VARCHAR NOT NULL DEFAULT 'EMS',
        "isDispatched"        BOOLEAN NOT NULL DEFAULT FALSE,
        "dispatchAttempts"    INTEGER NOT NULL DEFAULT 0,
        "lastDispatchAttemptAt" TIMESTAMPTZ,
        "dispatchError"       TEXT,
        "occurredAt"          TIMESTAMPTZ NOT NULL DEFAULT NOW()
        -- No updatedAt: this table is append-only
      );

      CREATE INDEX idx_audit_tx       ON audit_events ("targetTransactionId", "occurredAt");
      CREATE INDEX idx_audit_office   ON audit_events ("officeId", "occurredAt");
      CREATE INDEX idx_audit_actor    ON audit_events ("actorAuthId");
      CREATE INDEX idx_audit_action   ON audit_events ("actionType");
      CREATE INDEX idx_audit_occurred ON audit_events ("occurredAt");
    `);

    // ── 9. audit_dispatch_queue (Audit Log Service) ───────────────────────

    await qr.query(`
      CREATE TYPE dispatch_status_enum AS ENUM ('PENDING', 'RETRYING', 'DONE', 'DEAD');

      CREATE TABLE audit_dispatch_queue (
        id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "auditEventId"   UUID NOT NULL UNIQUE REFERENCES audit_events(id),
        payload          JSONB NOT NULL,
        status           dispatch_status_enum NOT NULL DEFAULT 'PENDING',
        "attemptCount"   INTEGER NOT NULL DEFAULT 0,
        "nextRetryAt"    TIMESTAMPTZ,
        "lastError"      TEXT,
        "createdAt"      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        "updatedAt"      TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE INDEX idx_dispatch_queue_status ON audit_dispatch_queue (status, "nextRetryAt");
    `);
  }

  public async down(qr: QueryRunner): Promise<void> {
    // Drop in reverse dependency order
    await qr.query(`DROP TABLE IF EXISTS audit_dispatch_queue CASCADE`);
    await qr.query(`DROP TABLE IF EXISTS audit_events CASCADE`);
    await qr.query(`DROP TABLE IF EXISTS pss_utilization_submissions CASCADE`);
    await qr.query(`DROP TABLE IF EXISTS service_performance_metrics CASCADE`);
    await qr.query(`DROP TABLE IF EXISTS compliance_snapshots CASCADE`);
    await qr.query(`DROP TABLE IF EXISTS pss_queue CASCADE`);
    await qr.query(`DROP TABLE IF EXISTS transactions CASCADE`);
    await qr.query(`DROP TABLE IF EXISTS pss_reference_cache CASCADE`);
    await qr.query(`DROP TABLE IF EXISTS users CASCADE`);

    await qr.query(`DROP TYPE IF EXISTS dispatch_status_enum`);
    await qr.query(`DROP TYPE IF EXISTS audit_action_type_enum`);
    await qr.query(`DROP TYPE IF EXISTS period_type_enum`);
    await qr.query(`DROP TYPE IF EXISTS pss_queue_status_enum`);
    await qr.query(`DROP TYPE IF EXISTS compliance_result_enum`);
    await qr.query(`DROP TYPE IF EXISTS documentary_status_enum`);
    await qr.query(`DROP TYPE IF EXISTS transaction_status_enum`);
    await qr.query(`DROP TYPE IF EXISTS pss_ref_type_enum`);
    await qr.query(`DROP TYPE IF EXISTS user_role_enum`);
  }
}

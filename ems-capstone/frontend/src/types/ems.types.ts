// ─── Enums (mirror backend exactly) ──────────────────────────────────────────

export type UserRole = 'STAFF' | 'SUBSYSTEM_ADMIN' | 'OPCR_EVALUATOR';

export type TransactionStatus = 'PENDING' | 'IN_PROGRESS' | 'COMPLETED';

export type DocumentaryStatus = 'COMPLETE' | 'INCOMPLETE' | 'FOR_COMPLIANCE';

export type ComplianceResult =
  | 'COMPLIANT'
  | 'NON_COMPLIANT'
  | 'PENDING_COMPUTATION';

export type PeriodType = 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'QUARTERLY';

// ─── Auth ─────────────────────────────────────────────────────────────────────

export interface AuthUser {
  authServiceId: string;
  name: string;
  role: UserRole;
  officeId: string;
  officeName?: string;
}

// ─── User directory (EMS-001) ─────────────────────────────────────────────────

export interface User {
  id: string;
  authServiceId: string;
  name: string;
  role: UserRole;
  officeId: string;
  isActive: boolean;
}

// ─── Transaction (EMS-004–007) ────────────────────────────────────────────────

export interface Transaction {
  id: string;
  serviceId: string;
  serviceName: string;
  officeId: string;
  status: TransactionStatus;
  documentaryStatus: DocumentaryStatus;
  timeIn: string;           // ISO 8601
  timeOut: string | null;
  slaExcludedSeconds: number;
  complianceResult: ComplianceResult;
  pssComputedDurationDays: string | null;
  pssSubmittedAt: string | null;
  pssRespondedAt: string | null;
  assignedStaffId: string | null;
  assignedStaffName: string | null;
  isImmutable: boolean;
  intakeData: Record<string, unknown>;
  createdByAuthId: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateTransactionPayload {
  serviceId: string;
  serviceName: string;
  intakeData: Record<string, unknown>;
}

export interface UpdateStatusPayload {
  newStatus: TransactionStatus;
}

export interface UpdateDocumentaryStatusPayload {
  newDocumentaryStatus: DocumentaryStatus;
  remarks?: string;
}

export interface AssignStaffPayload {
  staffId: string;
  staffName: string;
}

// ─── SLA / Compliance (EMS-016, 017, 019) ────────────────────────────────────

export interface ComplianceSnapshot {
  id: string;
  officeId: string;
  periodType: PeriodType;
  periodLabel: string;
  periodStart: string;
  periodEnd: string;
  totalTransactions: number;
  compliantCount: number;
  nonCompliantCount: number;
  pendingComputationCount: number;
  complianceRate: string | null;
}

export interface ServicePerformanceMetric {
  id: string;
  officeId: string;
  serviceId: string;
  serviceName: string;
  periodType: PeriodType;
  periodLabel: string;
  totalTransactions: number;
  compliantCount: number;
  nonCompliantCount: number;
  pendingComputationCount: number;
  avgProcessingTimeSeconds: string | null;
  complianceRate: string | null;
}

export interface PendingCountResponse {
  officeId: string;
  pendingComputationCount: number;
}

// ─── Audit (EMS-024–026) ─────────────────────────────────────────────────────

export type AuditActionType =
  | 'TRANSACTION_CREATED'
  | 'TRANSACTION_STATUS_CHANGED'
  | 'TRANSACTION_COMPLETED'
  | 'TRANSACTION_ASSIGNED'
  | 'TRANSACTION_REASSIGNED'
  | 'DOCUMENTARY_STATUS_CHANGED'
  | 'PSS_RESULT_RECEIVED'
  | 'PSS_SUBMISSION_QUEUED'
  | 'PSS_SUBMISSION_RETRIED'
  | 'UTILIZATION_SUBMITTED'
  | 'REPORT_EXPORTED'
  | 'AUDIT_LOG_EXPORTED'
  | 'ACCESS_DENIED_401'
  | 'ACCESS_DENIED_403'
  | 'AUDIT_DISPATCH_FAILED';

export interface AuditEvent {
  id: string;
  actionType: AuditActionType;
  actorAuthId: string;
  actorName: string;
  actorRole: string;
  targetTransactionId: string | null;
  officeId: string;
  oldValue: string | null;
  newValue: string | null;
  remarks: string | null;
  ipAddress: string | null;
  subsystem: string;
  occurredAt: string;
}

// ─── API error shape (matches GlobalExceptionFilter) ─────────────────────────

export interface ApiError {
  statusCode: number;
  error: string;
  message: string;
  timestamp: string;
  path: string;
}

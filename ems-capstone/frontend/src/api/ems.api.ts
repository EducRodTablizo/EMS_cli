import { apiClient } from './client';
import type {
  User,
  UserRole,
  Transaction,
  CreateTransactionPayload,
  UpdateStatusPayload,
  UpdateDocumentaryStatusPayload,
  AssignStaffPayload,
  ComplianceSnapshot,
  ServicePerformanceMetric,
  PendingCountResponse,
  AuditEvent,
  AuditActionType,
  PeriodType,
} from '../types/ems.types';

// ─── User directory (EMS-001) ─────────────────────────────────────────────────

export const usersApi = {
  /** Returns active users scoped by the JWT office claim server-side */
  list: (filters?: { role?: UserRole; officeId?: string }) =>
    apiClient
      .get<User[]>('/api/users', { params: filters })
      .then((r) => r.data),
};

// ─── Transactions (EMS-004–007) ───────────────────────────────────────────────

export const transactionsApi = {
  /** EMS-013/014: List transactions (office-scoped by gateway + downstream) */
  list: (filters?: {
    status?: string;
    complianceResult?: string;
    serviceId?: string;
    assignedStaffId?: string;
  }) =>
    apiClient
      .get<Transaction[]>('/api/transactions', { params: filters })
      .then((r) => r.data),

  /** EMS-004: Create — time-in recorded server-side */
  create: (payload: CreateTransactionPayload) =>
    apiClient
      .post<Transaction>('/api/transactions', payload)
      .then((r) => r.data),

  /** Get a single transaction */
  getOne: (id: string) =>
    apiClient
      .get<Transaction>(`/api/transactions/${id}`)
      .then((r) => r.data),

  /** EMS-006: Forward-only status update */
  updateStatus: (id: string, payload: UpdateStatusPayload) =>
    apiClient
      .patch<Transaction>(`/api/transactions/${id}/status`, payload)
      .then((r) => r.data),

  /** EMS-007: Documentary status update (pauses/resumes SLA clock) */
  updateDocumentaryStatus: (id: string, payload: UpdateDocumentaryStatusPayload) =>
    apiClient
      .patch<Transaction>(`/api/transactions/${id}/documentary-status`, payload)
      .then((r) => r.data),

  /** EMS-005: Assign or reassign staff */
  assignStaff: (id: string, payload: AssignStaffPayload) =>
    apiClient
      .patch<Transaction>(`/api/transactions/${id}/assign`, payload)
      .then((r) => r.data),
};

// ─── SLA / Compliance (EMS-016, 017, 019, 028B) ──────────────────────────────

export interface SlaQueryParams {
  periodType?: PeriodType;
  periodLabel: string;
  start: string;  // ISO date string e.g. '2026-01-01'
  end: string;
}

export const slaApi = {
  /** EMS-016: Compliance rate snapshot for an office + period */
  getCompliance: (officeId: string, params: SlaQueryParams) =>
    apiClient
      .get<ComplianceSnapshot>(`/api/sla/compliance/${officeId}`, { params })
      .then((r) => r.data),

  /** EMS-017: Per-service metrics table */
  getMetrics: (officeId: string, params: SlaQueryParams) =>
    apiClient
      .get<ServicePerformanceMetric[]>(`/api/sla/metrics/${officeId}`, { params })
      .then((r) => r.data),

  /** EMS-019: Historical trend across multiple periods */
  getTrend: (officeId: string, serviceId: string, periods: string[]) =>
    apiClient
      .get<ServicePerformanceMetric[]>(`/api/sla/trend/${officeId}/${serviceId}`, {
        params: { periods: periods.join(',') },
      })
      .then((r) => r.data),

  /** EMS-028B: Count of transactions still awaiting PSS result */
  getPendingCount: (officeId: string) =>
    apiClient
      .get<PendingCountResponse>(`/api/sla/pending-count/${officeId}`)
      .then((r) => r.data),
};

// ─── Audit log (EMS-015, 026) ─────────────────────────────────────────────────

export interface AuditFilters {
  from?: string;
  to?: string;
  actionType?: AuditActionType;
  actorAuthId?: string;
  transactionId?: string;
}

export const auditApi = {
  /** EMS-015: Chronological audit timeline for one transaction */
  getByTransaction: (transactionId: string) =>
    apiClient
      .get<AuditEvent[]>(`/api/audit/transaction/${transactionId}`)
      .then((r) => r.data),

  /** EMS-026: Office-scoped audit log with optional filters */
  getByOffice: (officeId: string, filters?: AuditFilters) =>
    apiClient
      .get<AuditEvent[]>(`/api/audit/office/${officeId}`, { params: filters })
      .then((r) => r.data),
};

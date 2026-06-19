import { useState, useEffect, useCallback, useRef } from 'react';
import { transactionsApi, slaApi, auditApi, usersApi, SlaQueryParams, AuditFilters } from '../api/ems.api';
import { useAuth } from '../context/AuthContext';
import type {
  Transaction,
  CreateTransactionPayload,
  UpdateStatusPayload,
  UpdateDocumentaryStatusPayload,
  AssignStaffPayload,
  ComplianceSnapshot,
  ServicePerformanceMetric,
  AuditEvent,
  User,
  UserRole,
  ApiError,
} from '../types/ems.types';

// ─── Generic async state helper ───────────────────────────────────────────────

interface AsyncState<T> {
  data: T | null;
  isLoading: boolean;
  error: ApiError | null;
}

function useAsync<T>(
  fn: () => Promise<T>,
  deps: unknown[],
): AsyncState<T> & { refetch: () => void } {
  const [state, setState] = useState<AsyncState<T>>({
    data: null,
    isLoading: true,
    error: null,
  });
  const counter = useRef(0);

  const run = useCallback(async () => {
    const id = ++counter.current;
    setState((s) => ({ ...s, isLoading: true, error: null }));
    try {
      const data = await fn();
      if (id === counter.current) setState({ data, isLoading: false, error: null });
    } catch (err) {
      if (id === counter.current)
        setState({ data: null, isLoading: false, error: err as ApiError });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  useEffect(() => { run(); }, [run]);

  return { ...state, refetch: run };
}

// ─── User directory ───────────────────────────────────────────────────────────

export function useUsers(filters?: { role?: UserRole; officeId?: string }) {
  return useAsync<User[]>(
    () => usersApi.list(filters),
    [filters?.role, filters?.officeId],
  );
}

// ─── Transactions ─────────────────────────────────────────────────────────────

export function useTransactions(filters?: {
  status?: string;
  complianceResult?: string;
  serviceId?: string;
  assignedStaffId?: string;
}) {
  return useAsync<Transaction[]>(
    () => transactionsApi.list(filters),
    [filters?.status, filters?.complianceResult, filters?.serviceId, filters?.assignedStaffId],
  );
}

export function useTransaction(id: string) {
  return useAsync<Transaction>(() => transactionsApi.getOne(id), [id]);
}

/** Returns mutation helpers; caller is responsible for calling refetch() after success */
export function useTransactionMutations() {
  const [isMutating, setIsMutating] = useState(false);
  const [mutationError, setMutationError] = useState<ApiError | null>(null);

  const wrap = async <T>(fn: () => Promise<T>): Promise<T | null> => {
    setIsMutating(true);
    setMutationError(null);
    try {
      const result = await fn();
      return result;
    } catch (err) {
      setMutationError(err as ApiError);
      return null;
    } finally {
      setIsMutating(false);
    }
  };

  return {
    isMutating,
    mutationError,

    createTransaction: (payload: CreateTransactionPayload) =>
      wrap(() => transactionsApi.create(payload)),

    updateStatus: (id: string, payload: UpdateStatusPayload) =>
      wrap(() => transactionsApi.updateStatus(id, payload)),

    updateDocumentaryStatus: (id: string, payload: UpdateDocumentaryStatusPayload) =>
      wrap(() => transactionsApi.updateDocumentaryStatus(id, payload)),

    assignStaff: (id: string, payload: AssignStaffPayload) =>
      wrap(() => transactionsApi.assignStaff(id, payload)),
  };
}

// ─── SLA / Compliance ─────────────────────────────────────────────────────────

export function useComplianceSnapshot(officeId: string, params: SlaQueryParams) {
  return useAsync<ComplianceSnapshot>(
    () => slaApi.getCompliance(officeId, params),
    [officeId, params.periodLabel, params.start, params.end],
  );
}

export function useServiceMetrics(officeId: string, params: SlaQueryParams) {
  return useAsync<ServicePerformanceMetric[]>(
    () => slaApi.getMetrics(officeId, params),
    [officeId, params.periodLabel, params.start, params.end],
  );
}

export function useHistoricalTrend(
  officeId: string,
  serviceId: string,
  periods: string[],
) {
  return useAsync<ServicePerformanceMetric[]>(
    () => slaApi.getTrend(officeId, serviceId, periods),
    [officeId, serviceId, periods.join(',')],
  );
}

/** EMS-012/028B: Auto-polls every 60 s for the pending computation count */
export function usePendingComputationCount(officeId: string) {
  const [count, setCount] = useState<number>(0);
  const { user } = useAuth();

  useEffect(() => {
    if (!user) return;

    const fetchCount = () =>
      slaApi.getPendingCount(officeId).then((r) => setCount(r.pendingComputationCount));

    fetchCount();
    const interval = setInterval(fetchCount, 60_000);
    return () => clearInterval(interval);
  }, [officeId, user]);

  return count;
}

// ─── Audit log ────────────────────────────────────────────────────────────────

export function useTransactionAuditTimeline(transactionId: string) {
  return useAsync<AuditEvent[]>(
    () => auditApi.getByTransaction(transactionId),
    [transactionId],
  );
}

export function useOfficeAuditLog(officeId: string, filters?: AuditFilters) {
  return useAsync<AuditEvent[]>(
    () => auditApi.getByOffice(officeId, filters),
    [
      officeId,
      filters?.from,
      filters?.to,
      filters?.actionType,
      filters?.actorAuthId,
      filters?.transactionId,
    ],
  );
}

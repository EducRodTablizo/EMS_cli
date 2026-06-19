import React from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import {
  useTransactions,
  useTransactionMutations,
  usePendingComputationCount,
} from './hooks/useEms';

// ─── Example: Transaction list with create + status update ────────────────────

function TransactionList() {
  const { user } = useAuth();
  const { data: transactions, isLoading, error, refetch } = useTransactions();
  const { createTransaction, updateStatus, isMutating, mutationError } =
    useTransactionMutations();
  const pendingCount = usePendingComputationCount(user?.officeId ?? '');

  if (isLoading) return <p>Loading transactions…</p>;
  if (error)     return <p style={{ color: 'red' }}>Error: {error.message}</p>;

  const handleCreate = async () => {
    const result = await createTransaction({
      serviceId:   'svc-001',
      serviceName: 'Good Moral Certificate',
      intakeData:  { clientName: 'Juan dela Cruz', purpose: 'Employment' },
    });
    if (result) refetch();
  };

  const handleComplete = async (id: string) => {
    const result = await updateStatus(id, { newStatus: 'COMPLETED' });
    if (result) refetch();
  };

  return (
    <div>
      <h2>
        Transactions
        {pendingCount > 0 && (
          <span style={{ marginLeft: 8, color: 'orange' }}>
            ⏳ {pendingCount} pending PSS computation
          </span>
        )}
      </h2>

      <button onClick={handleCreate} disabled={isMutating}>
        + New Transaction
      </button>

      {mutationError && (
        <p style={{ color: 'red' }}>{mutationError.message}</p>
      )}

      <table>
        <thead>
          <tr>
            <th>Service</th>
            <th>Status</th>
            <th>Compliance</th>
            <th>Time In</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          {transactions?.map((tx) => (
            <tr key={tx.id}>
              <td>{tx.serviceName}</td>
              <td>{tx.status}</td>
              <td
                style={{
                  color:
                    tx.complianceResult === 'COMPLIANT'     ? 'green'  :
                    tx.complianceResult === 'NON_COMPLIANT' ? 'red'    : 'orange',
                }}
              >
                {tx.complianceResult}
              </td>
              <td>{new Date(tx.timeIn).toLocaleString()}</td>
              <td>
                {!tx.isImmutable && tx.status !== 'COMPLETED' && (
                  <button
                    onClick={() => handleComplete(tx.id)}
                    disabled={isMutating}
                  >
                    Mark Complete
                  </button>
                )}
                {tx.isImmutable && <span>🔒 Read-only</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ─── Auth gate ────────────────────────────────────────────────────────────────

function AuthGate() {
  const { user, isLoading, login, logout } = useAuth();

  if (isLoading) return <p>Restoring session…</p>;

  if (!user) {
    return (
      <div>
        <h2>EMS Login</h2>
        <p>
          Paste a JWT from the Central Auth Service to sign in.
          In production, redirect to the Central Auth login page instead.
        </p>
        <input
          id="token-input"
          type="text"
          placeholder="Bearer token…"
          style={{ width: '100%', marginBottom: 8 }}
        />
        <button
          onClick={() => {
            const el = document.getElementById('token-input') as HTMLInputElement;
            if (el.value) login(el.value.replace('Bearer ', '').trim());
          }}
        >
          Sign in
        </button>
      </div>
    );
  }

  return (
    <div>
      <header style={{ display: 'flex', justifyContent: 'space-between' }}>
        <span>
          👤 {user.name} · {user.role} · Office {user.officeId}
        </span>
        <button onClick={logout}>Sign out</button>
      </header>
      <TransactionList />
    </div>
  );
}

// ─── Root ─────────────────────────────────────────────────────────────────────

export default function App() {
  return (
    <AuthProvider>
      <AuthGate />
    </AuthProvider>
  );
}

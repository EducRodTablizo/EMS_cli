import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  ReactNode,
} from 'react';
import { tokenStorage } from '../api/client';
import type { AuthUser } from '../types/ems.types';

// ─── Types ────────────────────────────────────────────────────────────────────

interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  isLoading: boolean;
  /** Call this after receiving a JWT from the Central Auth login page */
  login: (token: string) => void;
  logout: () => void;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Decode JWT payload without verification (the server verifies on every call) */
function decodeJwtPayload(token: string): Record<string, unknown> | null {
  try {
    const base64 = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(base64));
  } catch {
    return null;
  }
}

function isTokenExpired(token: string): boolean {
  const payload = decodeJwtPayload(token);
  if (!payload?.exp) return true;
  return Date.now() >= (payload.exp as number) * 1000;
}

function payloadToUser(payload: Record<string, unknown>): AuthUser {
  return {
    authServiceId: payload.sub as string,
    name: (payload.name ?? payload.sub) as string,
    role: payload.role as AuthUser['role'],
    officeId: payload.officeId as string,
    officeName: payload.officeName as string | undefined,
  };
}

// ─── Context ──────────────────────────────────────────────────────────────────

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser]   = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Restore session from localStorage on mount
  useEffect(() => {
    const saved = tokenStorage.get();
    if (saved && !isTokenExpired(saved)) {
      const payload = decodeJwtPayload(saved);
      if (payload) {
        setToken(saved);
        setUser(payloadToUser(payload));
      }
    } else {
      tokenStorage.clear();
    }
    setIsLoading(false);
  }, []);

  // Listen for 401 events emitted by the axios interceptor
  useEffect(() => {
    const handle = () => {
      setToken(null);
      setUser(null);
      tokenStorage.clear();
    };
    window.addEventListener('ems:unauthorized', handle);
    return () => window.removeEventListener('ems:unauthorized', handle);
  }, []);

  const login = useCallback((newToken: string) => {
    const payload = decodeJwtPayload(newToken);
    if (!payload) throw new Error('Invalid token');
    tokenStorage.set(newToken);
    setToken(newToken);
    setUser(payloadToUser(payload));
  }, []);

  const logout = useCallback(() => {
    tokenStorage.clear();
    setToken(null);
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, token, isLoading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}

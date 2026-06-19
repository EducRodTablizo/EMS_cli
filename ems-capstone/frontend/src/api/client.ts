import axios, {
  AxiosInstance,
  AxiosError,
  InternalAxiosRequestConfig,
  AxiosResponse,
} from 'axios';
import type { ApiError } from '../types/ems.types';

// ─── Constants ────────────────────────────────────────────────────────────────

const BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';
const TOKEN_KEY = 'ems_access_token';

// ─── Token helpers ────────────────────────────────────────────────────────────

export const tokenStorage = {
  get: (): string | null => localStorage.getItem(TOKEN_KEY),
  set: (token: string): void => localStorage.setItem(TOKEN_KEY, token),
  clear: (): void => localStorage.removeItem(TOKEN_KEY),
};

// ─── Axios instance ───────────────────────────────────────────────────────────

export const apiClient: AxiosInstance = axios.create({
  baseURL: BASE_URL,
  headers: { 'Content-Type': 'application/json' },
  timeout: 15_000,
});

// ─── Request interceptor: attach JWT ─────────────────────────────────────────

apiClient.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    const token = tokenStorage.get();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error),
);

// ─── Response interceptor: normalise errors ───────────────────────────────────

apiClient.interceptors.response.use(
  (response: AxiosResponse) => response,
  (error: AxiosError<ApiError>) => {
    const status = error.response?.status;
    const body   = error.response?.data;

    // 401 → clear token and redirect to login
    if (status === 401) {
      tokenStorage.clear();
      // Emit a custom event so AuthContext can react without a hard import cycle
      window.dispatchEvent(new CustomEvent('ems:unauthorized'));
    }

    // Re-throw a structured error so call sites can read .statusCode / .message
    const structured: ApiError = body ?? {
      statusCode: status ?? 0,
      error: 'NETWORK_ERROR',
      message: error.message,
      timestamp: new Date().toISOString(),
      path: error.config?.url ?? '',
    };

    return Promise.reject(structured);
  },
);

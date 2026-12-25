import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import { TokenStorage } from '@/lib/auth/storage';

export const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api/v1';

/** Endpoints where a 401 means "wrong credentials", not "expired session". */
const PUBLIC_AUTH = ['/auth/login', '/auth/register', '/auth/mfa/verify'];

export const apiClient = axios.create({ baseURL: API_URL, timeout: 30_000 });

apiClient.interceptors.request.use((config) => {
  const token = TokenStorage.getAccessToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

let refreshing: Promise<string> | null = null;

/**
 * Swap the refresh token for a new pair. Refresh tokens work once, and reusing
 * one signs the person out everywhere, so requests in this tab share one call
 * and a browser lock keeps other tabs from spending the same token.
 */
export function refreshAccessToken(staleToken: string | null): Promise<string> {
  refreshing ??= withLock(async () => {
    const current = TokenStorage.getAccessToken();
    if (current && current !== staleToken) return current;

    const refreshToken = TokenStorage.getRefreshToken();
    if (!refreshToken) throw new Error('Signed out');
    const { data } = await axios.post(`${API_URL}/auth/refresh`, {
      refresh_token: refreshToken,
    });
    TokenStorage.setTokens(data.access_token, data.refresh_token);
    return data.access_token as string;
  }).finally(() => {
    refreshing = null;
  });
  return refreshing;
}

async function withLock(task: () => Promise<string>): Promise<string> {
  // Browsers only offer locks on https and localhost.
  if (!navigator.locks) return task();
  return await navigator.locks.request('mindvault-refresh', task);
}

/** Forget the session and return to sign-in, keeping the current page. */
export function endSession() {
  TokenStorage.clearTokens();
  const { pathname, search } = window.location;
  if (/^\/(login|register|invitations)(\/|$)/.test(pathname)) return;
  const here = pathname + search;
  window.location.assign(`/login?next=${encodeURIComponent(here)}`);
}

type RetriableConfig = InternalAxiosRequestConfig & { retried?: boolean };

apiClient.interceptors.response.use(undefined, async (error: AxiosError) => {
  const request = error.config as RetriableConfig | undefined;
  const expired =
    error.response?.status === 401 &&
    request &&
    !request.retried &&
    !PUBLIC_AUTH.some((path) => request.url?.startsWith(path));
  if (!expired) throw error;

  request.retried = true;
  const sent = String(request.headers.Authorization ?? '').replace('Bearer ', '');
  try {
    await refreshAccessToken(sent || null);
  } catch (refreshError) {
    // Only a rejected token ends the session; a dropped connection does not.
    const rejected = !axios.isAxiosError(refreshError) || refreshError.response?.status === 401;
    if (rejected) endSession();
    throw error;
  }
  return apiClient(request);
});

/** A sentence for the person, from whatever went wrong. */
export function errorMessage(error: unknown): string {
  if (!axios.isAxiosError(error)) {
    return error instanceof Error ? error.message : 'Something went wrong. Try again.';
  }
  if (!error.response) {
    return 'MindVault can’t be reached. Check your connection and try again.';
  }
  const { status, data } = error.response;
  if (status === 413) return 'That file is larger than 25 MB.';
  if (status === 415) return 'That file type isn’t supported. Use PDF, Word, Markdown or text.';
  if (status === 429) return 'Too many requests just now. Wait a minute and try again.';
  if (status >= 500) return 'MindVault had a problem. Try again in a moment.';
  return typeof data?.detail === 'string'
    ? data.detail
    : 'Check what you entered and try again.';
}

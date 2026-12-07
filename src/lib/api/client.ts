import Constants from 'expo-constants';
import { Platform } from 'react-native';

import { tokenStore, type Role } from './tokenStore';

const API_PORT = 5050;

/**
 * Where the API lives:
 * 1. EXPO_PUBLIC_API_URL when set (deployed server).
 * 2. In development, the computer running the Expo dev server — the phone already reaches it
 *    over Wi-Fi, so the API on port 5050 of the same machine is reachable too.
 */
function resolveBaseUrl(): string {
  const env = process.env.EXPO_PUBLIC_API_URL;
  if (env) return env.replace(/\/+$/, '');
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    const { protocol, hostname, port, origin } = window.location;
    // Expo's dev server (8081 / 19006) → API on 5050 of the same machine; otherwise the web app
    // is served by the API itself (production, e.g. Render) → same origin.
    if (port === '8081' || port === '19006') return `${protocol}//${hostname}:${API_PORT}`;
    return origin;
  }
  const host = Constants.expoConfig?.hostUri?.split(':')[0];
  return `http://${host || 'localhost'}:${API_PORT}`;
}

export const API_URL = resolveBaseUrl();

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    /** Extra details the server sent with the error (e.g. tries_left, minutes, left). */
    public data: Record<string, unknown> = {},
  ) {
    super(code);
  }
}

const onUnauthorized: Partial<Record<Role, () => void>> = {};
/** Called by the auth provider so an expired/invalid token signs that person out. */
export function setUnauthorizedHandler(role: Role, fn: (() => void) | undefined) {
  onUnauthorized[role] = fn;
}

type Options = {
  method?: string;
  body?: unknown;
  form?: FormData;
  /** Which login to send: the shop owner's (default), the customer's, or none. */
  auth?: Role | false;
  timeoutMs?: number;
};

export async function api<T>(path: string, { method = 'GET', body, form, auth = 'owner', timeoutMs = 20_000 }: Options = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (auth) {
    const token = await tokenStore.getToken(auth);
    if (token) headers.Authorization = `Bearer ${token}`;
  }

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  let res: Response;
  try {
    res = await fetch(`${API_URL}/api${path}`, {
      method,
      headers,
      body: form ?? (body !== undefined ? JSON.stringify(body) : undefined),
      signal: ctrl.signal,
    });
  } catch {
    throw new ApiError(0, 'network');
  } finally {
    clearTimeout(timer);
  }

  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const code = typeof data?.error === 'string' ? data.error : 'server_error';
    if (res.status === 401 && auth) onUnauthorized[auth]?.();
    throw new ApiError(res.status, code, data && typeof data === 'object' ? data : {});
  }
  return data as T;
}

export const isNetworkError = (e: unknown) => e instanceof ApiError && e.code === 'network';

import axios from 'axios';
import { getAccessToken, getRefreshToken, setAccessToken, clearTokens } from './tokenStore';

export const BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000';

export const GOOGLE_AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';

export const GOOGLE_REDIRECT_URL = '/';

export const TOKEN_EXCHANGED_URL = 'https://oauth2.googleapis.com/token';

export const USER_INFO_URL = 'https://www.googleapis.com/oauth2/v3/userinfo';

export const GOOGLE_PUBLIC_KEY_URL = 'https://www.googleapis.com/oauth2/v3/certs';

export const apiClient = axios.create({
  baseURL: BASE_URL,
  headers: { 'Content-Type': 'application/json' },
});

// Attach the current access token to every request. Read straight from the
// token store (not a captured value) so a token refreshed mid-flight is used
// on the retry without any extra plumbing.
apiClient.interceptors.request.use((config) => {
  const token = getAccessToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Endpoints that must never trigger the refresh-on-401 dance below — either
// because they're how you get a token in the first place (login/register) or
// because retrying them through refresh would recurse. Notably /auth/me is
// NOT here: it must refresh-and-retry like any other call, otherwise a simple
// page reload after the access token expires would log the user out even
// though the refresh token is still perfectly valid.
const AUTH_ENDPOINTS_EXCLUDED_FROM_REFRESH = ['/auth/login', '/auth/register', '/auth/refresh', '/auth/logout'];

/**
 * A lightweight pub-sub so the auth layer can react to a confirmed,
 * unrecoverable 401 (refresh attempted and REJECTED by the backend, or no
 * refresh token to try) without every call site checking individually.
 * Transient refresh failures (network, timeout, 5xx) never reach this — they
 * are not a session end. AuthContext is the sole subscriber.
 */
const unauthorizedListeners = new Set();

export function onUnauthorized(listener) {
  unauthorizedListeners.add(listener);
  return () => unauthorizedListeners.delete(listener);
}

function notifyUnauthorized() {
  unauthorizedListeners.forEach((listener) => listener());
}

/**
 * Outcome of refreshAccessToken() — callers branch on these rather than a
 * bare success boolean:
 *   OK         a new access token was stored; retry the original request.
 *   REJECTED   the backend definitively refused the refresh token (401/403),
 *              or there is no refresh token at all — the session is over.
 *   TRANSIENT  the refresh call itself failed (offline, timeout, 5xx,
 *              malformed response). The session must be preserved untouched.
 */
export const REFRESH_OUTCOME = {
  OK: 'ok',
  REJECTED: 'rejected',
  TRANSIENT: 'transient',
};

// Coalesces concurrent refresh attempts into ONE in-flight request, so ten
// API calls that hit a 401 at the same moment share a single POST
// /auth/refresh instead of firing ten of them.
let refreshInFlight = null;

export function refreshAccessToken() {
  if (refreshInFlight) return refreshInFlight;

  refreshInFlight = (async () => {
    const refreshToken = getRefreshToken();
    if (!refreshToken) return REFRESH_OUTCOME.REJECTED;

    try {
      // Bare axios (not apiClient) so this call can never re-enter the
      // response interceptor and recurse.
      const { data } = await axios.post(
        `${BASE_URL}/auth/refresh`,
        { refresh_token: refreshToken },
        { headers: { 'Content-Type': 'application/json' } },
      );
      if (!data?.access_token) return REFRESH_OUTCOME.TRANSIENT;
      // The refresh response is { access_token } ONLY — the refresh token and
      // session expiration are never touched by a refresh.
      setAccessToken(data.access_token);
      return REFRESH_OUTCOME.OK;
    } catch (err) {
      const status = err?.response?.status;
      // 401/403 = the backend definitively rejected the refresh token
      // (expired/revoked). Anything else (429, 5xx, offline) says nothing
      // about the token's validity and must not destroy a valid session.
      if (status === 401 || status === 403) return REFRESH_OUTCOME.REJECTED;
      return REFRESH_OUTCOME.TRANSIENT;
    }
  })().finally(() => {
    refreshInFlight = null;
  });

  return refreshInFlight;
}

apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    const status = error.response?.status;
    const url = originalRequest?.url ?? '';
    const isExcluded = AUTH_ENDPOINTS_EXCLUDED_FROM_REFRESH.some((path) => url.includes(path));

    if (status === 401 && originalRequest && !originalRequest._retry && !isExcluded) {
      originalRequest._retry = true;

      const outcome = await refreshAccessToken();
      if (outcome === REFRESH_OUTCOME.OK) {
        // Retry exactly once with the new access token (the request
        // interceptor re-reads it from the store) — never twice.
        return apiClient(originalRequest);
      }
      if (outcome === REFRESH_OUTCOME.TRANSIENT) {
        // The refresh CALL failed, not the refresh token. Keep the stored
        // session intact and surface a retryable error for this request.
        return Promise.reject(error);
      }

      // Confirmed session end: the backend rejected the refresh token, or
      // there was none to try.
      clearTokens();
      notifyUnauthorized();
    }

    return Promise.reject(error);
  },
);

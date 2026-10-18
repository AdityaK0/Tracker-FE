import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { authApi } from '../api/endpoints';
import { onUnauthorized, refreshAccessToken, REFRESH_OUTCOME } from '../api/client';
import {
  clearTokens,
  getRefreshToken,
  getSessionExpiresAt,
  hasValidAccessToken,
  setTokens,
} from '../api/tokenStore';

const AuthContext = createContext(null);

/**
 * Auth states:
 * - 'loading': checking for an existing session on load (or re-checking).
 * - 'authenticated' / 'unauthenticated': resolved state.
 *
 * `status` is more granular than a plain `isLoading` boolean because a
 * transient backend failure must not sign the user out — see the restore
 * effect below. `isLoading`/`isAuthenticated` are still exposed for the route
 * guards that only care about "is it safe to decide yet".
 */
export function AuthProvider({ children }) {
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const locationRef = useRef(location);
  useEffect(() => {
    locationRef.current = location;
  }, [location]);

  const [user, setUser] = useState(null);
  const [status, setStatus] = useState('loading');
  // Absolute session expiration from login/register (display-only; refresh
  // never changes it, and the backend stays the authority on validity).
  const [sessionExpiresAt, setSessionExpiresAtState] = useState(() => getSessionExpiresAt());
  const statusRef = useRef(status);
  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  // Re-checks the session against the backend without clearing an existing
  // session on a transient error. Used by verify flows / profile refresh.
  const refreshSession = useCallback(async () => {
    try {
      const current = await authApi.me();
      setUser(current);
      setStatus(current ? 'authenticated' : 'unauthenticated');
      return current;
    } catch {
      return null;
    }
  }, []);

  // Restore the session on first load (including every browser refresh, since
  // React state — but not the tokens themselves — is lost then). A still-valid
  // persisted access token is used as-is; only a missing/expired one triggers
  // a proactive refresh. A request-time 401 is still handled reactively by
  // client.js's own refresh-and-retry.
  //
  // Three outcomes are distinguished:
  //   - session resolved             -> 'authenticated'
  //   - backend confirmed no session -> 'unauthenticated'
  //   - transient failure (offline, timeout, 5xx) -> stay 'loading' and retry
  //     with backoff; a network problem is NOT evidence the session ended.
  useEffect(() => {
    let cancelled = false;
    let retryTimer = null;
    let retryAttempt = 0;

    const RETRY_DELAYS_MS = [5000, 15000, 30000, 60000];

    function settle(nextStatus, nextUser = null) {
      if (cancelled) return;
      setUser(nextUser);
      setStatus(nextStatus);
      // Re-read from the store: login/register wrote it, or client.js cleared
      // it alongside the tokens on a confirmed session end.
      setSessionExpiresAtState(getSessionExpiresAt());
    }

    function scheduleRetry() {
      if (cancelled) return;
      const delay = RETRY_DELAYS_MS[Math.min(retryAttempt, RETRY_DELAYS_MS.length - 1)];
      retryAttempt += 1;
      retryTimer = setTimeout(restoreSession, delay);
    }

    async function restoreSession() {
      if (!hasValidAccessToken()) {
        if (!getRefreshToken()) {
          settle('unauthenticated');
          return;
        }
        const outcome = await refreshAccessToken();
        if (cancelled) return;
        if (outcome === REFRESH_OUTCOME.REJECTED) {
          // Backend confirmed the refresh token is dead; client.js has
          // already cleared the local session. Show the login gate.
          settle('unauthenticated');
          return;
        }
        if (outcome === REFRESH_OUTCOME.TRANSIENT) {
          // Could not reach the backend. Keep the stored session and retry.
          scheduleRetry();
          return;
        }
        // REFRESH_OUTCOME.OK: only the access token was replaced.
      }

      try {
        const current = await authApi.me();
        if (cancelled) return;
        if (current) {
          settle('authenticated', current);
        } else {
          // Backend answered 401 for /auth/me — client.js already ran the
          // refresh-and-retry dance first. Confirmed session end.
          settle('unauthenticated');
        }
      } catch (err) {
        if (cancelled) return;
        const errStatus = err?.response?.status ?? 0;
        const isTransient = errStatus === 0 || errStatus >= 500 || errStatus === 429;
        if (isTransient) {
          scheduleRetry();
          return;
        }
        // A confirmed non-transient rejection (e.g. 403 disabled account) is
        // a session end — clear the stored session too.
        clearTokens();
        settle('unauthenticated');
      }
    }

    restoreSession();
    return () => {
      cancelled = true;
      clearTimeout(retryTimer);
    };
  }, []);

  // Centralized session-expiry handling. By the time this fires, client.js has
  // already tried the refresh dance and the backend CONFIRMED the refresh
  // token is no longer valid (401/403), or there was none to try. We only
  // treat this as an expiry (as opposed to a failed login attempt) when we
  // currently believe the user is authenticated.
  useEffect(() => {
    return onUnauthorized(() => {
      if (statusRef.current !== 'authenticated') return;
      setUser(null);
      setStatus('unauthenticated');
      setSessionExpiresAtState(getSessionExpiresAt());
      // One account's cached data must never be visible to the next session.
      queryClient.clear();
      if (locationRef.current.pathname !== '/login') {
        navigate('/login', {
          replace: true,
          state: { message: 'Your session has expired. Please sign in again.' },
        });
      }
    });
  }, [navigate, queryClient]);

  const login = useCallback(async (username, password) => {
    // authApi.login already persists the returned tokens in the token store
    // (see api/endpoints.js); mirror the session expiration in state.
    const data = await authApi.login(username, password);
    setUser(data?.user ?? null);
    setStatus('authenticated');
    setSessionExpiresAtState(getSessionExpiresAt());
    return data;
  }, []);

  const register = useCallback(async (username, fullname, email, password) => {
    const data = await authApi.register(username, fullname, email, password);
    setUser(data?.user ?? null);
    setStatus('authenticated');
    setSessionExpiresAtState(getSessionExpiresAt());
    return data;
  }, []);

  // Used by the OAuth callback page: tokens arrive as URL query params rather
  // than through a form submit.
  const loginWithTokens = useCallback(async (accessToken, refreshToken) => {
    setTokens({ accessToken, refreshToken });
    setSessionExpiresAtState(getSessionExpiresAt());
    const me = await authApi.me();
    setUser(me);
    setStatus('authenticated');
    return me;
  }, []);

  const logout = useCallback(async () => {
    const refreshToken = getRefreshToken();
    // Clear locally first so logout always succeeds from the UI's point of
    // view even if the network call below fails.
    clearTokens();
    setUser(null);
    setStatus('unauthenticated');
    setSessionExpiresAtState(null);
    queryClient.clear();
    if (!refreshToken) return;
    try {
      await authApi.logout(refreshToken);
    } catch {
      // Best-effort server-side revoke; local state is already clean.
    }
  }, [queryClient]);

  const refreshUser = useCallback(async () => {
    try {
      const fresh = await authApi.me();
      setUser(fresh);
      return true;
    } catch {
      return false;
    }
  }, []);

  const value = useMemo(
    () => ({
      user,
      status,
      sessionExpiresAt,
      isLoading: status === 'loading',
      isAuthenticated: status === 'authenticated',
      login,
      register,
      loginWithTokens,
      logout,
      refreshUser,
      refreshSession,
    }),
    [user, status, sessionExpiresAt, login, register, loginWithTokens, logout, refreshUser, refreshSession],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

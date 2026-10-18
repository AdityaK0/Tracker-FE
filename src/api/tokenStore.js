import { isJwtExpired, getJwtExpiryMs } from './jwt';

/**
 * Token storage for the tracker backend's bearer-token auth contract:
 *
 *   - access_token: a short-lived JWT (ACCESS_TOKEN_EXPIRE_MINUTES, default
 *     15 min). Persisted in localStorage (not just memory) and mirrored in a
 *     module-level variable for synchronous reads; the two are always written
 *     together. Persisting it is what lets a browser refresh restore an
 *     already-valid session without an unconditional /auth/refresh round-trip
 *     (see AuthContext's init effect, which checks hasValidAccessToken()
 *     before ever calling refresh).
 *   - refresh_token: an opaque token issued only by login/register. It has a
 *     FIXED lifetime (REFRESH_TOKEN_EXPIRE_DAYS) and is NEVER rotated or
 *     extended: POST /auth/refresh returns only { access_token } and reuses
 *     the same refresh token for the whole session. It is revoked only by
 *     logout or session expiry.
 *   - session_expires_at: the absolute session expiration returned by
 *     login/register, stored verbatim and never touched by a refresh.
 *
 * There is no HttpOnly-cookie session on this backend, so browser storage is
 * the one deliberate place tokens live; all three values are read/written
 * only here (plus client.js injecting the Authorization header). Passwords
 * are never stored anywhere.
 */

const ACCESS_TOKEN_KEY = 'access_token';
const REFRESH_TOKEN_KEY = 'refresh_token';
const SESSION_EXPIRES_AT_KEY = 'session_expires_at';

// Treat a token as due for refresh slightly before it actually expires, so a
// request doesn't race a token that expires mid-flight.
const EXPIRY_BUFFER_MS = 20_000;

function readStorage(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key, value) {
  try {
    if (value) {
      localStorage.setItem(key, value);
    } else {
      localStorage.removeItem(key);
    }
  } catch {
    // Storage unavailable (private browsing, disabled storage): the session
    // simply won't survive a reload; nothing else to do here.
  }
}

// Hydrated synchronously from localStorage on module load, so a browser
// refresh has the previous access token available immediately rather than
// starting every session from null.
let accessToken = readStorage(ACCESS_TOKEN_KEY);

export function getAccessToken() {
  return accessToken;
}

export function setAccessToken(token) {
  accessToken = token ?? null;
  writeStorage(ACCESS_TOKEN_KEY, accessToken);
}

export function getRefreshToken() {
  return readStorage(REFRESH_TOKEN_KEY);
}

export function setRefreshToken(token) {
  writeStorage(REFRESH_TOKEN_KEY, token ?? null);
}

export function setTokens({ accessToken: newAccessToken, refreshToken: newRefreshToken }) {
  setAccessToken(newAccessToken);
  setRefreshToken(newRefreshToken);
}

/**
 * The absolute session expiration that login/register returned, or null when
 * there is no session. Refresh NEVER writes this — the session does not slide.
 */
export function getSessionExpiresAt() {
  return readStorage(SESSION_EXPIRES_AT_KEY);
}

export function setSessionExpiresAt(value) {
  writeStorage(SESSION_EXPIRES_AT_KEY, value);
}

export function clearTokens() {
  setAccessToken(null);
  setRefreshToken(null);
  setSessionExpiresAt(null);
}

/** The current access token's `exp` claim in epoch milliseconds, or null. */
export function getAccessTokenExpiry() {
  return accessToken ? getJwtExpiryMs(accessToken) : null;
}

/** True if there's an access token and it isn't expired (within the refresh buffer). */
export function hasValidAccessToken() {
  return Boolean(accessToken) && !isJwtExpired(accessToken, EXPIRY_BUFFER_MS);
}

/**
 * Minimal, non-verifying JWT payload decode — used only to read the `exp`
 * claim so the client can decide whether a persisted access token is worth
 * trying before making a request. This is NOT validation: a token that
 * decodes cleanly and looks unexpired can still be rejected by the backend
 * (revoked, wrong signature, clock skew) — that is what the refresh-on-401
 * path in client.js is for. A token that fails to decode, or has no numeric
 * `exp`, is treated as expired rather than trusted.
 */
function base64UrlDecode(segment) {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  return atob(padded);
}

function decodeJwtPayload(token) {
  if (typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const binary = base64UrlDecode(parts[1]);
    const json = decodeURIComponent(
      Array.from(binary, (c) => `%${c.charCodeAt(0).toString(16).padStart(2, '0')}`).join(''),
    );
    return JSON.parse(json);
  } catch {
    return null;
  }
}

/** The token's `exp` claim in epoch milliseconds, or null if missing/unreadable. */
export function getJwtExpiryMs(token) {
  const payload = decodeJwtPayload(token);
  if (!payload || typeof payload.exp !== 'number') return null;
  return payload.exp * 1000;
}

/**
 * True if the token has no readable/valid expiry, or expires within
 * `bufferMs` of now (default 0) — a small buffer avoids a request racing a
 * token that expires mid-flight.
 */
export function isJwtExpired(token, bufferMs = 0) {
  const expiryMs = getJwtExpiryMs(token);
  if (expiryMs === null) return true;
  return Date.now() + bufferMs >= expiryMs;
}

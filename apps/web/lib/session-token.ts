import { createHash, randomBytes } from 'node:crypto';

/** Session ids are lowercase UUIDs */
const uuid = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';

/** `<session id>.<secret>`, or only `<session id>` for legacy sessions */
const sessionTokenRegex = new RegExp(`^(${uuid})(\\.[A-Za-z0-9_-]{43})?$`);

/**
 * Generate a new session refresh token (stored in the `gw2me-session` cookie): `<session id>.<secret>`.
 * The secret is 32 random bytes, so a fast hash is enough to store the token (see {@link hashSessionToken}).
 * The session id lets the session be found even if the secret is outdated, so reuse of an old token can be detected.
 */
export function generateSessionToken(sessionId: string): string {
  return `${sessionId}.${randomBytes(32).toString('base64url')}`;
}

/**
 * Get the session id from a session refresh token.
 * Legacy sessions used the session id as cookie value, they are marked with `legacy: true`.
 */
export function parseSessionToken(token: string): { sessionId: string, legacy: boolean } | undefined {
  const match = token.match(sessionTokenRegex);

  return match
    ? { sessionId: match[1], legacy: !match[2] }
    : undefined;
}

/** Hash a session refresh token for storing in / looking it up from the db (`UserSession.refreshToken`) */
export function hashSessionToken(token: string): string {
  return createHash('sha256').update(token).digest('base64url');
}

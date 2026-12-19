import type { Prisma } from '@gw2me/database';

/**
 * A session expires if it was not used for this long (in seconds).
 *
 * gw2.me is usually only visited during setup and again when a new app uses it as identity provider,
 * so this is intentionally long. There is no absolute cap and no per-session expiry,
 * changing this value applies to all sessions at once.
 *
 * Must stay ≤ 400 days: browsers cap cookie lifetimes at that, so the refresh cookie would expire before the session.
 */
export const SESSION_TIMEOUT = 365 * 24 * 60 * 60;

/** Sessions last used before this date are expired. */
function sessionExpiryCutoff(now: Date): Date {
  return new Date(now.valueOf() - SESSION_TIMEOUT * 1000);
}

/** When a session last used at `lastUsed` expires. */
export function getSessionExpiresAt(lastUsed: Date): Date {
  return new Date(lastUsed.valueOf() + SESSION_TIMEOUT * 1000);
}

/** Prisma filter matching only sessions that are not expired. Use this for every session lookup. */
export function sessionValidWhere(now = new Date()) {
  return { lastUsed: { gt: sessionExpiryCutoff(now) }} satisfies Prisma.UserSessionWhereInput;
}

/** Prisma filter matching only expired sessions (the inverse of {@link sessionValidWhere}), for cleanup. */
export function sessionExpiredWhere(now = new Date()) {
  return { lastUsed: { lte: sessionExpiryCutoff(now) }} satisfies Prisma.UserSessionWhereInput;
}

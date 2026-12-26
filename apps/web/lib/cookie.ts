import { ResponseCookie } from 'next/dist/compiled/@edge-runtime/cookies';
import { createJwt } from './jwt';
import type { LoginError } from '@/app/login/form';
import { getBaseUrl } from './url';
import { SESSION_JWT_LIFETIME } from './session-jwt';
import { getSafeReturnTo } from './return-to';

/** `Domain` of the legacy cookies, which were scoped to the hostname of the configured `BASE_URL` (including subdomains) */
async function legacyCookieDomain(): Promise<string> {
  return (await getBaseUrl()).hostname;
}

/** Holds the session refresh token */
export const SessionCookieName = '__Host-gw2me-session';
/** Holds the short-lived session JWT */
export const AccessCookieName = '__Host-gw2me-access';

/**
 * Previous names of the session cookies, which were also sent to all subdomains.
 * The proxy still accepts the refresh token from the legacy cookie and replaces it with the new cookies.
 * TODO: remove at the end of 2027, all remaining legacy cookies are expired by then (see `SESSION_TIMEOUT`)
 */
export const LegacySessionCookieName = 'gw2me-session';
const LegacyAccessCookieName = 'gw2me-access';

/** Remembers the last logged in user, to show the correct login providers on the login page */
export const UserCookieName = '__Host-gw2me-user';
/** Previous name of the user cookie. TODO: remove together with `LegacySessionCookieName` */
const LegacyUserCookieName = 'gw2me-user';
export const LoginErrorCookieName = '__Host-gw2me-login-error';

type CookieAttributes = Omit<ResponseCookie, 'value' | 'expires' | 'maxAge'>;

/**
 * Attributes shared by the session cookies.
 * The `__Host-` prefix makes sure they are only sent to this host (not to subdomains) and can't be set by subdomains.
 * It requires `Secure`, `Path=/` and no `Domain`, also when deleting the cookies.
 * With DBSC, the access cookie is the bound cookie and is matched by these attributes, so don't change them lightly.
 */
const sessionCookieAttributes = {
  // SameSite=none is required for FedCM (see https://github.com/fedidcg/FedCM/issues/587)
  sameSite: 'none',
  httpOnly: true,
  priority: 'high',
  path: '/',
  secure: true,
} satisfies Omit<CookieAttributes, 'name'>;

/** The refresh token cookie, expires together with the session */
export function authCookie(refreshToken: string, expires: Date): ResponseCookie {
  return {
    ...sessionCookieAttributes,
    name: SessionCookieName,
    value: refreshToken,
    expires,
  };
}

/** The access cookie holding the session JWT, expires together with the JWT */
export function accessCookie(sessionJwt: string): ResponseCookie {
  return {
    ...sessionCookieAttributes,
    name: AccessCookieName,
    value: sessionJwt,
    maxAge: SESSION_JWT_LIFETIME,
  };
}

interface DeletableCookies {
  delete(options: CookieAttributes): unknown,
}

interface ReadableCookies {
  get(name: string): { value: string } | undefined,
}

/** Get the session refresh token from the cookies of a request */
export function getRefreshToken(cookieStore: ReadableCookies): string | undefined {
  return cookieStore.get(SessionCookieName)?.value ?? cookieStore.get(LegacySessionCookieName)?.value;
}

/** Delete the session cookies, including the legacy cookies */
export async function deleteSessionCookies(cookieStore: DeletableCookies) {
  cookieStore.delete({ ...sessionCookieAttributes, name: SessionCookieName });
  cookieStore.delete({ ...sessionCookieAttributes, name: AccessCookieName });
  await deleteLegacySessionCookies(cookieStore);
}

/** Delete the legacy session cookies. Deleting a cookie only works with the same `Domain` it was set with. */
export async function deleteLegacySessionCookies(cookieStore: DeletableCookies) {
  const domain = await legacyCookieDomain();

  cookieStore.delete({ ...sessionCookieAttributes, domain, name: LegacySessionCookieName });
  cookieStore.delete({ ...sessionCookieAttributes, domain, name: LegacyAccessCookieName });
}

/** Attributes of the user cookie, also needed to delete it */
const userCookieAttributes = {
  name: UserCookieName,

  sameSite: 'lax',
  httpOnly: true,
  priority: 'medium',
  path: '/',
  secure: true,
} satisfies CookieAttributes;

export async function userCookie(userId: string): Promise<ResponseCookie> {
  const userJwt = await createJwt({ sub: userId });

  return {
    ...userCookieAttributes,
    value: userJwt,
    maxAge: 31536000
  };
}

/** Get the JWT of the user cookie */
export function getUserCookieValue(cookieStore: ReadableCookies): string | undefined {
  return cookieStore.get(UserCookieName)?.value ?? cookieStore.get(LegacyUserCookieName)?.value;
}

/** Delete the user cookie, including the legacy cookie */
export async function deleteUserCookie(cookieStore: DeletableCookies) {
  cookieStore.delete(userCookieAttributes);
  await deleteLegacyUserCookie(cookieStore);
}

/** Delete the legacy user cookie, after it was replaced with the new cookie */
export async function deleteLegacyUserCookie(cookieStore: DeletableCookies) {
  cookieStore.delete({ ...userCookieAttributes, name: LegacyUserCookieName, domain: await legacyCookieDomain() });
}

/** Attributes of the login error cookie, also needed to delete it */
const loginErrorCookieAttributes = {
  name: LoginErrorCookieName,

  sameSite: 'lax',
  httpOnly: true,
  priority: 'high',
  path: '/',
  secure: true,
} satisfies CookieAttributes;

export async function loginErrorCookie(err: LoginError): Promise<ResponseCookie> {
  const errorJwt = await createJwt({ err });

  return {
    ...loginErrorCookieAttributes,
    value: errorJwt,
    maxAge: 60
  };
}

export function deleteLoginErrorCookie(cookieStore: DeletableCookies) {
  cookieStore.delete(loginErrorCookieAttributes);
}

/** How long a user has to complete the login at the provider (in seconds) */
export const LOGIN_REQUEST_LIFETIME = 10 * 60;

const LoginStateCookiePrefix = '__Host-gw2me-login-';

export function loginStateCookieName(state: string): string {
  return `${LoginStateCookiePrefix}${state}`;
}

/**
 * Binds an upstream provider login request (identified by its `state`) to the browser that started it.
 * The callback only accepts a `state` if this cookie is present, which prevents login CSRF.
 * The `__Host-` prefix makes sure the cookie can't be set from other subdomains.
 */
export function loginStateCookie(state: string, returnTo: string | undefined): ResponseCookie {
  return {
    name: loginStateCookieName(state),
    value: JSON.stringify({ returnTo }),

    // SameSite=lax is required so the cookie is sent on the top-level redirect back from the provider
    sameSite: 'lax',
    httpOnly: true,
    priority: 'high',
    path: '/',
    secure: true,
    maxAge: LOGIN_REQUEST_LIFETIME,
  };
}

export function parseLoginStateCookie(value: string | undefined): { returnTo?: string } | undefined {
  if(!value) {
    return undefined;
  }

  try {
    const parsed: unknown = JSON.parse(value);

    if(typeof parsed !== 'object' || parsed === null) {
      return undefined;
    }

    // only allow same-origin paths (prevents open redirects)
    const returnTo = 'returnTo' in parsed ? getSafeReturnTo(parsed.returnTo) : undefined;
    return { returnTo };
  } catch {
    return undefined;
  }
}

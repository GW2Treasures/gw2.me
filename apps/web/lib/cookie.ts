import { ResponseCookie } from 'next/dist/compiled/@edge-runtime/cookies';
import { createJwt } from './jwt';
import type { LoginError } from '@/app/login/form';
import { getBaseUrl } from './url';
import { SESSION_JWT_LIFETIME } from './session-jwt';
import { getSafeReturnTo } from './return-to';

/** Cookies are scoped to the hostname of the configured `BASE_URL`. */
async function cookieDomain(): Promise<string> {
  return (await getBaseUrl()).hostname;
}

/** Holds the session refresh token */
export const SessionCookieName = 'gw2me-session';
/** Holds the short-lived session JWT */
export const AccessCookieName = 'gw2me-access';
export const UserCookieName = 'gw2me-user';
export const LoginErrorCookieName = 'gw2me-login-error';

type CookieAttributes = Omit<ResponseCookie, 'value' | 'expires' | 'maxAge'>;

/**
 * Attributes shared by the session cookies (`gw2me-session` and `gw2me-access`).
 * Deleting a cookie only works with the same `Domain` and `Path`, so always use these to delete them.
 * With DBSC, `gw2me-access` is the bound cookie and is matched by these attributes, so don't change them lightly.
 */
async function sessionCookieAttributes(name: typeof SessionCookieName | typeof AccessCookieName): Promise<CookieAttributes> {
  return {
    name,

    domain: await cookieDomain(),
    // SameSite=none is required for FedCM (see https://github.com/fedidcg/FedCM/issues/587)
    sameSite: 'none',
    httpOnly: true,
    priority: 'high',
    path: '/',
    secure: true,
  };
}

/** The refresh token cookie, expires together with the session */
export async function authCookie(refreshToken: string, expires: Date): Promise<ResponseCookie> {
  return {
    ...await sessionCookieAttributes(SessionCookieName),
    value: refreshToken,
    expires,
  };
}

/** The access cookie holding the session JWT, expires together with the JWT */
export async function accessCookie(sessionJwt: string): Promise<ResponseCookie> {
  return {
    ...await sessionCookieAttributes(AccessCookieName),
    value: sessionJwt,
    maxAge: SESSION_JWT_LIFETIME,
  };
}

interface DeletableCookies {
  delete(options: CookieAttributes): unknown,
}

/** Delete both session cookies */
export async function deleteSessionCookies(cookieStore: DeletableCookies) {
  cookieStore.delete(await sessionCookieAttributes(SessionCookieName));
  cookieStore.delete(await sessionCookieAttributes(AccessCookieName));
}

/** Attributes of the `gw2me-user` cookie, also needed to delete it */
async function userCookieAttributes(): Promise<CookieAttributes> {
  return {
    name: UserCookieName,

    domain: await cookieDomain(),
    sameSite: 'lax',
    httpOnly: true,
    priority: 'medium',
    path: '/',
    secure: true,
  };
}

export async function userCookie(userId: string): Promise<ResponseCookie> {
  const userJwt = await createJwt({ sub: userId });

  return {
    ...await userCookieAttributes(),
    value: userJwt,
    maxAge: 31536000
  };
}

export async function deleteUserCookie(cookieStore: DeletableCookies) {
  cookieStore.delete(await userCookieAttributes());
}

/** Attributes of the `gw2me-login-error` cookie, also needed to delete it */
async function loginErrorCookieAttributes(): Promise<CookieAttributes> {
  return {
    name: LoginErrorCookieName,

    domain: await cookieDomain(),
    sameSite: 'lax',
    httpOnly: true,
    priority: 'high',
    path: '/',
    secure: true,
  };
}

export async function loginErrorCookie(err: LoginError): Promise<ResponseCookie> {
  const errorJwt = await createJwt({ err });

  return {
    ...await loginErrorCookieAttributes(),
    value: errorJwt,
    maxAge: 60
  };
}

export async function deleteLoginErrorCookie(cookieStore: DeletableCookies) {
  cookieStore.delete(await loginErrorCookieAttributes());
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

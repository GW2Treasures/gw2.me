import { ResponseCookie } from 'next/dist/compiled/@edge-runtime/cookies';
import { createJwt } from './jwt';
import { LoginError } from '@/app/login/form';
import { getBaseUrl } from './url';

/** Cookies are scoped to the hostname of the configured `BASE_URL`. */
function cookieDomain(): string {
  return getBaseUrl().hostname;
}

export const SessionCookieName = 'gw2me-session';
export const UserCookieName = 'gw2me-user';
export const LoginErrorCookieName = 'gw2me-login-error';

export function authCookie(sessionId: string): ResponseCookie {
  return {
    name: SessionCookieName,
    value: sessionId,

    domain: cookieDomain(),
    // SameSite=none is required for FedCM (see https://github.com/fedidcg/FedCM/issues/587)
    sameSite: 'none',
    httpOnly: true,
    priority: 'high',
    path: '/',
    secure: true,
  };
}

export async function userCookie(userId: string): Promise<ResponseCookie> {
  const userJwt = await createJwt({ sub: userId });

  return {
    name: UserCookieName,
    value: userJwt,

    domain: cookieDomain(),
    sameSite: 'lax',
    httpOnly: true,
    priority: 'medium',
    path: '/',
    secure: true,
    maxAge: 31536000
  };
}

export async function loginErrorCookie(err: LoginError): Promise<ResponseCookie> {
  const errorJwt = await createJwt({ err });

  return {
    name: LoginErrorCookieName,
    value: errorJwt,

    domain: cookieDomain(),
    sameSite: 'lax',
    httpOnly: true,
    priority: 'high',
    path: '/',
    secure: true,
    maxAge: 60
  };
}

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
    maxAge: 600,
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

    const returnTo = 'returnTo' in parsed && typeof parsed.returnTo === 'string' ? parsed.returnTo : undefined;
    return { returnTo };
  } catch {
    return undefined;
  }
}

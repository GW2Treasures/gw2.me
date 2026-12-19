import 'server-only';
import { UserProviderType } from '@gw2me/database/enums';
import { errors } from 'jose';
import { createJwt, JwtKeyPurpose, verifyJwt } from './jwt';

/** Lifetime of the session JWT (access cookie) in seconds */
export const SESSION_JWT_LIFETIME = 5 * 60;

/** Used both as `aud` claim and as key purpose */
const SESSION_JWT_AUDIENCE = 'gw2me:session' satisfies JwtKeyPurpose;

/** The session data stored in the session JWT */
export interface SessionJwtData {
  id: string,
  userId: string,
  userName: string,
  providerType: UserProviderType | null,
  providerAccountId: string | null,
}

interface SessionJwtPayload {
  sub: string,
  sid: string,
  name: string,
  pt?: UserProviderType,
  pa?: string,
}

/** Create a short-lived session JWT, signed with the derived session key */
export function createSessionJwt(session: SessionJwtData): Promise<string> {
  const payload: SessionJwtPayload = {
    sub: session.userId,
    sid: session.id,
    name: session.userName,
    pt: session.providerType ?? undefined,
    pa: session.providerAccountId ?? undefined,
  };

  return createJwt({
    ...payload,
    aud: SESSION_JWT_AUDIENCE,
    exp: Math.floor(Date.now() / 1000) + SESSION_JWT_LIFETIME,
  }, { key: SESSION_JWT_AUDIENCE });
}

/**
 * Verify a session JWT. Returns `undefined` if the JWT is invalid or expired.
 * `clockTolerance` (in seconds) accepts recently expired JWTs.
 */
export async function verifySessionJwt(jwt: string, { clockTolerance }: { clockTolerance?: number } = {}): Promise<SessionJwtData | undefined> {
  let payload;

  try {
    payload = await verifyJwt<Partial<SessionJwtPayload>>(jwt, {
      key: SESSION_JWT_AUDIENCE,
      algorithms: ['HS256'],
      audience: SESSION_JWT_AUDIENCE,
      requiredClaims: ['exp', 'sid', 'sub'],
      clockTolerance,
    });
  } catch(error) {
    if(error instanceof errors.JOSEError) {
      return undefined;
    }

    throw error;
  }

  const { sub, sid, name, pt, pa } = payload;

  if(typeof sub !== 'string' || typeof sid !== 'string' || typeof name !== 'string') {
    return undefined;
  }

  if(pt !== undefined && !Object.values(UserProviderType).includes(pt)) {
    return undefined;
  }

  if(pa !== undefined && typeof pa !== 'string') {
    return undefined;
  }

  // provider type and account id are always set together
  if((pt === undefined) !== (pa === undefined)) {
    return undefined;
  }

  return {
    id: sid,
    userId: sub,
    userName: name,
    providerType: pt ?? null,
    providerAccountId: pa ?? null,
  };
}

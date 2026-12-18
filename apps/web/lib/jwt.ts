import 'server-only';
import { JWTPayload, jwtVerify, JWTVerifyOptions, SignJWT } from 'jose';
import { hkdfSync } from 'node:crypto';

/**
 * Purposes with their own key, derived from `JWT_SECRET`.
 * Keys derived for different purposes are independent, e.g. a JWT signed with one of these keys never verifies with another key (or the raw `JWT_SECRET`).
 */
export type KeyPurpose =
  | 'gw2me:session'
  // HMAC key to derive the next session refresh token
  | 'gw2me:session-refresh';

/** Purposes used to sign JWTs */
export type JwtKeyPurpose = Extract<KeyPurpose, 'gw2me:session'>;

let rawKey: Uint8Array;
const derivedKeys = new Map<KeyPurpose, Uint8Array>();

function getRawKey() {
  // if key is already loaded, return it
  if(rawKey) {
    return rawKey;
  }

  // ensure JWT_SECRET env variable is set
  if(!process.env.JWT_SECRET) {
    throw new Error('JWT_SECRET env variable not set');
  }

  // read as UInt8Array and store in `rawKey`
  rawKey = new TextEncoder().encode(process.env.JWT_SECRET);

  // return the key
  return rawKey;
}

/** Derive an independent key for `purpose` from `JWT_SECRET` using HKDF. */
export function deriveKey(purpose: KeyPurpose) {
  let key = derivedKeys.get(purpose);

  if(!key) {
    key = new Uint8Array(hkdfSync('sha256', getRawKey(), '', purpose, 32));
    derivedKeys.set(purpose, key);
  }

  return key;
}

function getKey(purpose: JwtKeyPurpose | undefined) {
  return purpose ? deriveKey(purpose) : getRawKey();
}

export interface JwtKeyOptions {
  /** Sign/verify with the key derived for this purpose instead of the raw `JWT_SECRET` */
  key?: JwtKeyPurpose,
}

export function createJwt(payload: JWTPayload, { key }: JwtKeyOptions = {}) {
  const signer = new SignJWT(payload);
  signer.setProtectedHeader({ alg: 'HS256' });
  signer.setIssuer('gw2.me');
  signer.setIssuedAt();
  return signer.sign(getKey(key));
}

export async function verifyJwt<Payload = JWTPayload>(jwt: string, { key, ...options }: JWTVerifyOptions & JwtKeyOptions = {}) {
  const verified = await jwtVerify<Payload>(jwt, getKey(key), { issuer: 'gw2.me', ...options });
  return verified.payload;
}

import { describe, expect, it } from 'vitest';
import { generateSessionToken, hashSessionToken, parseSessionToken } from './session-token';

const sessionId = '0c2f6c8e-6f1e-4a8b-9d55-1f2a3b4c5d6e';

describe('session token', () => {
  it('generates the session id and 32 random bytes as base64url', () => {
    const token = generateSessionToken(sessionId);
    const [id, secret] = token.split('.');

    expect(id).toBe(sessionId);
    expect(Buffer.from(secret, 'base64url')).toHaveLength(32);
    expect(secret).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(generateSessionToken(sessionId)).not.toBe(token);
  });

  it('parses the session id', () => {
    expect(parseSessionToken(generateSessionToken(sessionId))).toEqual({ sessionId, legacy: false });
  });

  it('parses legacy tokens (only the session id)', () => {
    expect(parseSessionToken(sessionId)).toEqual({ sessionId, legacy: true });
  });

  it.each([
    '',
    'token',
    `${sessionId}.`,
    `${sessionId}.short`,
    `${sessionId}.${'a'.repeat(44)}`,
    `${sessionId}.${'a'.repeat(42)}+`,
    `x${sessionId}`,
    `${sessionId}x`,
    sessionId.toUpperCase(),
  ])('rejects invalid token %j', (token) => {
    expect(parseSessionToken(token)).toBeUndefined();
  });

  it('hashes with SHA-256 as base64url', () => {
    // echo -n "token" | openssl dgst -sha256 -binary | base64 | tr '+/' '-_' | tr -d '='
    expect(hashSessionToken('token')).toBe('PEaenWxYddN6Q_NT1PiOYfz4EsZu7jRXRlpAsNpBU-A');
  });
});

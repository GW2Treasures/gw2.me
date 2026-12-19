import { describe, expect, it } from 'vitest';
import { loginStateCookie, loginStateCookieName, parseLoginStateCookie } from './cookie';

describe('login state cookie', () => {
  it('uses a __Host- prefixed, host-only, secure cookie', () => {
    const cookie = loginStateCookie('abc', '/return');

    expect(cookie.name).toBe(loginStateCookieName('abc'));
    expect(cookie.name.startsWith('__Host-')).toBe(true);
    expect(cookie.domain).toBeUndefined();
    expect(cookie.path).toBe('/');
    expect(cookie.secure).toBe(true);
    expect(cookie.httpOnly).toBe(true);
    expect(cookie.sameSite).toBe('lax');
  });

  it('round-trips returnTo', () => {
    expect(parseLoginStateCookie(loginStateCookie('abc', '/return').value)).toEqual({ returnTo: '/return' });
    expect(parseLoginStateCookie(loginStateCookie('abc', undefined).value)).toEqual({ returnTo: undefined });
  });

  it('drops returnTo values that are not same-origin paths', () => {
    expect(parseLoginStateCookie(JSON.stringify({ returnTo: 'https://evil.example' }))).toEqual({ returnTo: undefined });
    expect(parseLoginStateCookie(JSON.stringify({ returnTo: '//evil.example' }))).toEqual({ returnTo: undefined });
    expect(parseLoginStateCookie(JSON.stringify({ returnTo: 42 }))).toEqual({ returnTo: undefined });
  });

  it('rejects missing or invalid values', () => {
    expect(parseLoginStateCookie(undefined)).toBeUndefined();
    expect(parseLoginStateCookie('')).toBeUndefined();
    expect(parseLoginStateCookie('not json')).toBeUndefined();
    expect(parseLoginStateCookie('null')).toBeUndefined();
  });
});

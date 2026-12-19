import { describe, expect, it } from 'vitest';
import { getSafeReturnTo } from './return-to';

describe('getSafeReturnTo', () => {
  it('accepts same-origin paths', () => {
    expect(getSafeReturnTo('/')).toBe('/');
    expect(getSafeReturnTo('/profile')).toBe('/profile');
    expect(getSafeReturnTo('/authorize/abc')).toBe('/authorize/abc');
    expect(getSafeReturnTo('/emails/verify?token=a%2Bb')).toBe('/emails/verify?token=a%2Bb');
    expect(getSafeReturnTo('/path#hash')).toBe('/path#hash');
  });

  it('normalizes paths', () => {
    expect(getSafeReturnTo('/a/../b')).toBe('/b');
    expect(getSafeReturnTo('/a\nb')).toBe('/ab');
    expect(getSafeReturnTo('/foo//bar')).toBe('/foo//bar');
  });

  it('rejects other origins', () => {
    for(const value of [
      'https://evil.example',
      'https://evil.example/profile',
      '//evil.example',
      '//evil.example/profile',
      '/\\evil.example',
      '\\\\evil.example',
      '/\t/evil.example',
      '/\n/evil.example',
      '/..//evil.example',
      '/.//evil.example',
      '/a/..//evil.example',
      '/%2e%2e//evil.example',
      '/./\\evil.example',
      '/a/../\\evil.example',
      'javascript:alert(1)',
      'data:text/html,test',
      'profile',
      ' /profile',
      '',
    ]) {
      expect(getSafeReturnTo(value), JSON.stringify(value)).toBeUndefined();
    }
  });

  it('rejects non-strings', () => {
    expect(getSafeReturnTo(undefined)).toBeUndefined();
    expect(getSafeReturnTo(null)).toBeUndefined();
    expect(getSafeReturnTo(42)).toBeUndefined();
    expect(getSafeReturnTo({ toString: () => '/profile' })).toBeUndefined();
  });
});

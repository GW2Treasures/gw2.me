import { describe, expect, it } from 'vitest';
import { OAuth2Error } from './error';
import { assertReverseDomainNameScheme, assertValidRedirectUri, isRegisteredRedirectUri } from './redirect-uri';

describe('assertValidRedirectUri', () => {
  it.each([
    'https://example.com',
    'https://example.com:8443/callback?foo=b%20r',
    'http://127.0.0.1:1234/callback',
    'http://[::1]:1234/callback',
    'http://localhost:4001/callback',
    'http://app.localhost:4001/callback',
    'com.example.app:/callback',
    'com.example.app://callback',
    'myapp://callback',
  ])('accepts %s', (uri) => {
    expect(() => assertValidRedirectUri(uri)).not.toThrow();
  });

  it.each([
    '',
    '/callback',
    '//example.com/callback',
    'https:example.com',
    'https:///example.com',
    'https://',
    'https://example.com\\@evil.example',
    ' https://example.com',
    'https://example.com/\n',
    'https://example.com/%zz',
    'https://example.com/#',
    'https://example.com/#fragment',
    'http://example.com/callback',
    'http://localhost.example.com/callback',
    'http://app.localhost.example.com/callback',
    'http://examplelocalhost/callback',
    'http://127.0.0.1@example.com/callback',
    'javascript:alert(1)',
    'JavaScript:alert(1)',
    'vbscript:msgbox(1)',
    'data:text/html,foo',
    'file:///etc/passwd',
  ])('rejects %j', (uri) => {
    expect(() => assertValidRedirectUri(uri)).toThrow(OAuth2Error);
  });
});

describe('assertReverseDomainNameScheme', () => {
  it.each([
    'https://example.com/callback',
    'http://localhost:4001/callback',
    'com.example.app:/callback',
  ])('accepts %s', (uri) => {
    expect(() => assertReverseDomainNameScheme(new URL(uri))).not.toThrow();
  });

  it('rejects myapp://callback', () => {
    expect(() => assertReverseDomainNameScheme(new URL('myapp://callback'))).toThrow(OAuth2Error);
  });
});

describe('isRegisteredRedirectUri', () => {
  it.each([
    ['https://example.com/callback', 'https://example.com/callback'],
    ['http://127.0.0.1:1234/callback', 'http://127.0.0.1/callback'],
    ['http://127.0.0.1/callback', 'http://127.0.0.1:1234/callback'],
    ['http://[::1]:1234?foo', 'http://[::1]?foo'],
  ])('%s matches %s', (uri, registered) => {
    expect(isRegisteredRedirectUri(uri, ['https://other.example/', registered])).toBe(true);
  });

  it.each([
    ['https://example.com', 'https://example.com/'],
    ['https://EXAMPLE.com/callback', 'https://example.com/callback'],
    ['https://example.com:443/callback', 'https://example.com/callback'],
    ['https://example.com/foo/../callback', 'https://example.com/callback'],
    ['https://example.com/callback?foo=bar', 'https://example.com/callback'],
    ['http://localhost:1234/callback', 'http://localhost/callback'],
    ['http://app.localhost:1234/callback', 'http://app.localhost/callback'],
    ['http://app.localhost/callback', 'http://localhost/callback'],
    ['http://127.0.0.1:1234/other', 'http://127.0.0.1/callback'],
    ['http://127.0.0.1:1234/callback', 'http://[::1]/callback'],
    ['http://127.0.0.1:80@example.com/', 'http://127.0.0.1@example.com/'],
  ])('%s does not match %s', (uri, registered) => {
    expect(isRegisteredRedirectUri(uri, [registered])).toBe(false);
  });
});

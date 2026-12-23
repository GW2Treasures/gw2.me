import { assert, fail, tryOrFail } from './assert';
import { OAuth2ErrorCode } from './error';

/** Characters allowed in an URI (RFC 3986 §2), `new URL()` is more lenient and for example removes whitespace or converts `\` to `/` */
const uriPattern = /^[a-z][a-z0-9+.-]*:(?:[a-z0-9\-._~:/?#[\]@!$&'()*+,;=]|%[0-9a-f]{2})+$/i;

/** Matches the port of loopback IPs. Has to be followed by the path, query or end, so userinfo (`127.0.0.1:80@example.com`) is not matched */
const loopbackPortPattern = /^(https?:\/\/(?:127\.0\.0\.1|\[::1\])):\d+(?=[/?]|$)/;

/** Schemes that are handled by the browser itself and could be used to execute code or access local data */
const blockedSchemes = ['javascript:', 'vbscript:', 'data:', 'blob:', 'file:', 'filesystem:', 'about:'];

/** `localhost` and all subdomains are reserved for loopback (RFC 6761 §6.3) */
function isLoopbackHostname(hostname: string): boolean {
  return ['127.0.0.1', '[::1]', 'localhost'].includes(hostname) || hostname.endsWith('.localhost');
}

/**
 * Verifies that the URI is allowed to be used as `redirect_uri`, regardless of it being registered.
 *
 * - Has to be an absolute URI without fragment (RFC 6749 §3.1.2)
 * - `http` is only allowed for loopback redirects (RFC 9700 §2.6, RFC 8252 §8.3)
 * - Schemes handled by the browser itself (like `javascript:` and `data:`) are rejected
 *
 * @throws OAuth2Error if the URI is not allowed
 */
export function assertValidRedirectUri(redirectUri: string): URL {
  assert(uriPattern.test(redirectUri), OAuth2ErrorCode.invalid_request, 'invalid redirect_uri');
  const url = tryOrFail(() => new URL(redirectUri), OAuth2ErrorCode.invalid_request, 'invalid redirect_uri');

  // `url.hash` is also empty for empty fragments, which are not allowed either
  fail(redirectUri.includes('#'), OAuth2ErrorCode.invalid_request, 'redirect_uri must not include a fragment');

  if(url.protocol === 'https:' || url.protocol === 'http:') {
    // `new URL()` also accepts `https:example.com` and `https:///example.com`
    assert(/^https?:\/\/[^/]/i.test(redirectUri), OAuth2ErrorCode.invalid_request, 'invalid redirect_uri');
    assert(url.protocol === 'https:' || isLoopbackHostname(url.hostname), OAuth2ErrorCode.invalid_request, 'redirect_uri must use https');
  } else {
    fail(blockedSchemes.includes(url.protocol), OAuth2ErrorCode.invalid_request, 'redirect_uri uses an unsupported scheme');
  }

  return url;
}

/**
 * Private-use URI schemes have to be based on a reverse domain name, so they contain a period (RFC 8252 §7.1, §8.4).
 *
 * Some existing clients still use schemes without a period, so this is only checked for newly registered redirect URIs for now.
 *
 * @throws OAuth2Error if the URI uses a private-use scheme without a period
 */
export function assertReverseDomainNameScheme(url: URL): void {
  if(url.protocol === 'https:' || url.protocol === 'http:') {
    return;
  }

  assert(url.protocol.includes('.'), OAuth2ErrorCode.invalid_request, 'private-use URI schemes must be based on a reverse domain name (for example com.example.app:/callback)');
}

/**
 * Remove the port of loopback IP redirect URIs, because native apps can use any port (RFC 8252 §7.3).
 * All other URIs are returned unmodified.
 */
export function stripLoopbackPort(redirectUri: string): string {
  return redirectUri.replace(loopbackPortPattern, '$1');
}

/**
 * Check if the `redirect_uri` is registered using simple string comparison without any normalization (RFC 9700 §4.1.3, RFC 3986 §6.2.1).
 * Only the port of loopback IPs is ignored.
 */
export function isRegisteredRedirectUri(redirectUri: string, registeredUris: string[]): boolean {
  const expected = stripLoopbackPort(redirectUri);

  return registeredUris.some((registered) => stripLoopbackPort(registered) === expected);
}

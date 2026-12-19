import { describe, expect, it } from 'vitest';
import { corsHeaders } from './cors-header';

describe('corsHeaders', () => {
  it('only sets Vary without Origin', () => {
    expect(corsHeaders(new Request('https://gw2.me/api/user'))).toStrictEqual({ Vary: 'Origin' });
  });

  it('exposes WWW-Authenticate', () => {
    const headers = corsHeaders(new Request('https://gw2.me/api/user', { headers: { Origin: 'https://example.com' }}));

    expect(headers).toMatchObject({
      'Access-Control-Allow-Origin': 'https://example.com',
      'Access-Control-Expose-Headers': 'WWW-Authenticate',
    });
    expect(headers).not.toHaveProperty('Access-Control-Allow-Headers');
  });

  it('allows the DPoP header in preflight requests', () => {
    const headers = corsHeaders(new Request('https://gw2.me/api/user', { method: 'OPTIONS', headers: { Origin: 'https://example.com' }}));

    expect(headers).toMatchObject({ 'Access-Control-Allow-Headers': 'authorization, content-type, dpop' });
  });
});

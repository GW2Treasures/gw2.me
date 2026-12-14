import { describe, expect, it } from 'vitest';
import { getSteamReturnTo, verifySteamAssertion } from './steam-openid';

const authRequest = {
  redirect_uri: 'https://gw2.me/auth/callback/steam',
  state: 'test-state',
};

function createAssertion(overrides: Record<string, string | undefined> = {}): Record<string, string | undefined> {
  return {
    'openid.ns': 'http://specs.openid.net/auth/2.0',
    'openid.mode': 'id_res',
    'openid.op_endpoint': 'https://steamcommunity.com/openid/login',
    'openid.claimed_id': 'https://steamcommunity.com/openid/id/76561197960287930',
    'openid.identity': 'https://steamcommunity.com/openid/id/76561197960287930',
    'openid.return_to': 'https://gw2.me/auth/callback/steam?state=test-state',
    'openid.response_nonce': '2026-12-14T21:00:00Zabc',
    'openid.assoc_handle': '1234567890',
    'openid.signed': 'signed,op_endpoint,claimed_id,identity,return_to,response_nonce,assoc_handle',
    'openid.sig': 'sig',
    ...overrides,
  };
}

describe('steam openid', () => {
  it('builds return_to including state', () => {
    expect(getSteamReturnTo(authRequest.redirect_uri, authRequest.state)).toBe('https://gw2.me/auth/callback/steam?state=test-state');
  });

  it('accepts a valid assertion', () => {
    expect(verifySteamAssertion(createAssertion(), authRequest)).toBe('76561197960287930');
  });

  it('rejects assertions issued for a different relying party', () => {
    expect(() => verifySteamAssertion(createAssertion({ 'openid.return_to': 'https://evil.example/steam/callback' }), authRequest)).toThrow('return_to');
  });

  it('rejects assertions issued for a different login request', () => {
    expect(() => verifySteamAssertion(createAssertion({ 'openid.return_to': 'https://gw2.me/auth/callback/steam?state=other-state' }), authRequest)).toThrow('return_to');
  });

  it('rejects assertions from a different OP', () => {
    expect(() => verifySteamAssertion(createAssertion({ 'openid.op_endpoint': 'https://evil.example/openid/login' }), authRequest)).toThrow('op_endpoint');
  });

  it('rejects non-positive assertions', () => {
    expect(() => verifySteamAssertion(createAssertion({ 'openid.mode': 'cancel' }), authRequest)).toThrow();
    expect(() => verifySteamAssertion(createAssertion({ 'openid.ns': undefined }), authRequest)).toThrow();
  });

  it('rejects assertions where security relevant fields are not signed', () => {
    expect(() => verifySteamAssertion(createAssertion({ 'openid.signed': 'signed,op_endpoint,claimed_id,identity,response_nonce,assoc_handle' }), authRequest)).toThrow('signed');
    expect(() => verifySteamAssertion(createAssertion({ 'openid.signed': undefined }), authRequest)).toThrow('signed');
  });

  it('rejects invalid claimed ids', () => {
    expect(() => verifySteamAssertion(createAssertion({ 'openid.claimed_id': 'https://evil.example/openid/id/76561197960287930' }), authRequest)).toThrow('claimed_id');
    expect(() => verifySteamAssertion(createAssertion({ 'openid.identity': 'https://steamcommunity.com/openid/id/1' }), authRequest)).toThrow('claimed_id');
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Gw2MeClient } from './client.js';
import type { DPoPParams } from './types.js';

// nonces are stored by origin, so every test uses a different one
let url: string;
let testId = 0;

const fetchMock = vi.fn<(url: URL, init: RequestInit) => Promise<Response>>();
const dpop = vi.fn((params: DPoPParams) => `proof:${params.nonce}`);

const nonceErrorBody = (nonce: string) => Response.json({ error: 'use_dpop_nonce' }, { status: 400, headers: { 'DPoP-Nonce': nonce }});
const nonceErrorHeader = (nonce: string) => new Response(null, { status: 401, headers: { 'DPoP-Nonce': nonce, 'WWW-Authenticate': 'DPoP algs="ES256", error="use_dpop_nonce"' }});

const sentProofs = () => fetchMock.mock.calls.map(([, init]) => new Headers(init.headers).get('DPoP'));

describe('DPoP nonce', () => {
  beforeEach(() => {
    url = `https://${testId++}.example.com/`;
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetAllMocks();
    dpop.mockImplementation((params) => `proof:${params.nonce}`);
  });

  const client = () => new Gw2MeClient({ client_id: 'client' }, { url });

  it.each([
    ['getAccessToken', () => client().getAccessToken({ code: 'code', redirect_uri: '/', dpop })],
    ['refreshToken', () => client().refreshToken({ refresh_token: 'refresh', dpop })],
    ['pushAuthorizationRequest', () => client().pushAuthorizationRequest({ redirect_uri: '/', scopes: [], dpop })],
  ])('retries %s with nonce', async (_, run) => {
    fetchMock.mockResolvedValueOnce(nonceErrorBody('a')).mockResolvedValueOnce(Response.json({ ok: true }));

    await expect(run()).resolves.toEqual({ ok: true });
    expect(sentProofs()).toEqual(['proof:undefined', 'proof:a']);
    expect(String(fetchMock.mock.calls[1][1].body)).toBe(String(fetchMock.mock.calls[0][1].body));
  });

  it('retries API requests with nonce', async () => {
    fetchMock.mockResolvedValueOnce(nonceErrorHeader('a')).mockResolvedValueOnce(new Response());

    await client().api('token', { dpop }).saveSettings({ foo: 'bar' });

    expect(sentProofs()).toEqual(['proof:undefined', 'proof:a']);
    expect(dpop).toHaveBeenLastCalledWith({ htm: 'POST', htu: `${url}api/user/settings`, accessToken: 'token', nonce: 'a' });
    expect(fetchMock.mock.calls[1][1]).toMatchObject({ method: 'POST', body: '{"foo":"bar"}', headers: { Authorization: 'DPoP token' }});
  });

  it('uses the latest nonce for following requests', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(Response.json({}, { headers: { 'DPoP-Nonce': `${fetchMock.mock.calls.length}` }})));

    await client().refreshToken({ refresh_token: 'refresh', dpop });
    await client().api('token', { dpop }).user();
    await client().api('token', { dpop }).user();

    expect(sentProofs()).toEqual(['proof:undefined', 'proof:1', 'proof:2']);
  });

  it('only retries once', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(nonceErrorBody('a')));

    await expect(client().refreshToken({ refresh_token: 'refresh', dpop })).rejects.toThrow('gw2.me returned an error');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('does not retry other errors and keeps the error message', async () => {
    fetchMock.mockResolvedValue(Response.json({ error: 'invalid_grant', error_description: 'Invalid refresh_token' }, { status: 400, headers: { 'DPoP-Nonce': 'a' }}));

    await expect(client().refreshToken({ refresh_token: 'refresh', dpop })).rejects.toThrow('Invalid refresh_token');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('does not retry without DPoP', async () => {
    fetchMock.mockResolvedValue(nonceErrorBody('a'));

    await expect(client().refreshToken({ refresh_token: 'refresh' })).rejects.toThrow('gw2.me returned an error');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(sentProofs()).toEqual([null]);
  });
});

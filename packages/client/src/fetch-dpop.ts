import type { DPoPCallback, DPoPParams } from './types.js';

/** The most recent nonce received from each server (by origin) */
const nonces = new Map<string, string>();

export interface FetchWithDPoPInit extends Omit<RequestInit, 'headers' | 'body'> {
  method: string,
  headers: Record<string, string>,
  // the body might have to be sent twice, so it can't be a stream
  body?: string | URLSearchParams,
}

/**
 * Sends a request including a DPoP proof if the `dpop` callback is set.
 *
 * If the server requires a nonce, the request is retried once with the nonce provided by the server.
 * The nonce is then used for all following requests, until the server provides a new one.
 *
 * @see https://datatracker.ietf.org/doc/html/rfc9449#section-8
 */
export async function fetchWithDPoP(url: URL, init: FetchWithDPoPInit, dpop: DPoPCallback | undefined, accessToken?: string): Promise<Response> {
  if(!dpop) {
    return fetch(url, init);
  }

  const send = async () => {
    const params: DPoPParams = { htm: init.method, htu: url.toString(), accessToken, nonce: nonces.get(url.origin) };
    const response = await fetch(url, { ...init, headers: { ...init.headers, DPoP: await dpop(params) }});

    // the server can provide a new nonce with every response, not only with errors (RFC 9449 §8.2)
    const nonce = response.headers.get('DPoP-Nonce');
    if(nonce) {
      nonces.set(url.origin, nonce);
    }

    return response;
  };

  const response = await send();

  return await isNonceRequired(response) ? send() : response;
}

async function isNonceRequired(response: Response): Promise<boolean> {
  // without a new nonce the retry would fail with the same error
  if(![400, 401].includes(response.status) || !response.headers.has('DPoP-Nonce')) {
    return false;
  }

  // protected resources return the error in the `WWW-Authenticate` header (RFC 9449 §9)
  if(response.headers.get('WWW-Authenticate')?.includes('error="use_dpop_nonce"')) {
    return true;
  }

  // the authorization server returns the error in the body (RFC 9449 §8),
  // which has to be cloned because it is read again if this is a different error
  const body = await response.clone().json().catch(() => undefined);
  return body?.error === 'use_dpop_nonce';
}

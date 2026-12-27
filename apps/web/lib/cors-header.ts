const varyHeader = { Vary: 'Origin' };

export interface CorsOptions {
  /**
   * Allow requests with credentials (cookies).
   * Only enable for endpoints that need cookies and verify the origin or are otherwise protected (like FedCM).
   * Endpoints authenticated with tokens or client credentials do not need this.
   */
  credentials?: boolean,
}

export function corsHeaders(request: Request, { credentials = false }: CorsOptions = {}) {
  if(!request.headers.has('Origin')) {
    return varyHeader;
  }

  return {
    ...varyHeader,
    'Access-Control-Allow-Origin': request.headers.get('Origin')!,
    ...(credentials ? { 'Access-Control-Allow-Credentials': 'true' } : {}),
    // allow clients to read the authentication challenges of error responses (RFC 6750 §3, RFC 9449 §7.1)
    // and the nonce required for DPoP proofs (RFC 9449 §8)
    'Access-Control-Expose-Headers': 'WWW-Authenticate, DPoP-Nonce',
    ...(request.method === 'OPTIONS' ? {
      'Access-Control-Allow-Methods': 'OPTIONS, GET, POST',
      // `dpop` is required to send DPoP proofs (RFC 9449 §4.1)
      'Access-Control-Allow-Headers': 'authorization, content-type, dpop',
      'Access-Control-Max-Age': '600'
    } : {})
  };
}

const varyHeader = { Vary: 'Origin' };

export function corsHeaders(request: Request) {
  if(!request.headers.has('Origin')) {
    return varyHeader;
  }

  return {
    ...varyHeader,
    'Access-Control-Allow-Origin': request.headers.get('Origin')!,
    'Access-Control-Allow-Credentials': 'true',
    // allow clients to read the authentication challenges of error responses (RFC 6750 §3, RFC 9449 §7.1)
    'Access-Control-Expose-Headers': 'WWW-Authenticate',
    ...(request.method === 'OPTIONS' ? {
      'Access-Control-Allow-Methods': 'OPTIONS, GET, POST',
      // `dpop` is required to send DPoP proofs (RFC 9449 §4.1)
      'Access-Control-Allow-Headers': 'authorization, content-type, dpop',
      'Access-Control-Max-Age': '600'
    } : {})
  };
}

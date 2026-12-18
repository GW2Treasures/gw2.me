import { supportedDPoPAlgorithms } from '@/lib/oauth/dpop';
import { AuthenticationMethod } from '@/lib/oauth/types';
import { getBaseUrl } from '@/lib/url';
import { Scope } from '@gw2me/client';
import { NextResponse } from 'next/server';

export function GET() {
  const baseUrl = getBaseUrl();

  const metadata = {
    issuer: baseUrl.origin,
    service_documentation: new URL('/dev/docs', baseUrl),

    authorization_endpoint: new URL('/oauth2/authorize', baseUrl),
    response_types_supported: ['code'],
    response_modes_supported: ['query'],
    scopes_supported: Object.values(Scope),
    code_challenge_methods_supported: ['S256'],
    authorization_response_iss_parameter_supported: true,
    dpop_signing_alg_values_supported: supportedDPoPAlgorithms,

    pushed_authorization_request_endpoint: new URL('/oauth2/par', baseUrl),
    require_pushed_authorization_requests: false,

    token_endpoint: new URL('/api/token', baseUrl),
    grant_types_supported: ['authorization_code', 'refresh_token'],
    token_endpoint_auth_methods_supported: Object.values(AuthenticationMethod),

    revocation_endpoint: new URL('/api/token/revoke', baseUrl),
    revocation_endpoint_auth_methods_supported: Object.values(AuthenticationMethod),

    introspection_endpoint: new URL('/api/token/introspect', baseUrl),
    introspection_endpoint_auth_methods_supported: Object.values(AuthenticationMethod),
  };

  return NextResponse.json(metadata);
}

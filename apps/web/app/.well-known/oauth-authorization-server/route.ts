import { supportedDPoPAlgorithms } from '@/lib/oauth/dpop';
import { AuthenticationMethod } from '@/lib/oauth/types';
import { getBaseUrl, getUrl } from '@/lib/url';
import { Scope } from '@gw2me/client';
import { NextResponse } from 'next/server';

export function GET() {
  const metadata = {
    issuer: getBaseUrl().origin,
    service_documentation: getUrl('/dev/docs'),

    authorization_endpoint: getUrl('/oauth2/authorize'),
    response_types_supported: ['code'],
    response_modes_supported: ['query'],
    scopes_supported: Object.values(Scope),
    code_challenge_methods_supported: ['S256'],
    authorization_response_iss_parameter_supported: true,
    dpop_signing_alg_values_supported: supportedDPoPAlgorithms,

    pushed_authorization_request_endpoint: getUrl('/oauth2/par'),
    require_pushed_authorization_requests: false,

    token_endpoint: getUrl('/api/token'),
    grant_types_supported: ['authorization_code', 'refresh_token'],
    token_endpoint_auth_methods_supported: Object.values(AuthenticationMethod),

    revocation_endpoint: getUrl('/api/token/revoke'),
    revocation_endpoint_auth_methods_supported: Object.values(AuthenticationMethod),

    introspection_endpoint: getUrl('/api/token/introspect'),
    introspection_endpoint_auth_methods_supported: Object.values(AuthenticationMethod),
  };

  return NextResponse.json(metadata);
}

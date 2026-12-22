import { supportedDPoPAlgorithms } from '@/lib/oauth/dpop';
import { getBaseUrl, getUrl } from '@/lib/url';
import { Scope } from '@gw2me/client';
import { NextResponse } from 'next/server';

/**
 * OAuth 2.0 Protected Resource Metadata of the gw2.me API.
 * gw2.me is both the protected resource and the authorization server, so both are identified by the origin.
 *
 * @see https://datatracker.ietf.org/doc/html/rfc9728#section-2
 */
export async function GET() {
  const origin = (await getBaseUrl()).origin;

  const metadata = {
    resource: origin,
    resource_name: 'gw2.me',
    resource_documentation: await getUrl('/dev/docs'),

    authorization_servers: [origin],
    scopes_supported: Object.values(Scope),
    bearer_methods_supported: ['header'],

    dpop_signing_alg_values_supported: supportedDPoPAlgorithms,
    dpop_bound_access_tokens_required: false,
  };

  return NextResponse.json(metadata);
}

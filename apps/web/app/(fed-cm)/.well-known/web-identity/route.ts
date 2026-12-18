import { getUrl } from '@/lib/url';
import type { IdentityProviderWellKnown } from '@fedcm/server';
import { NextResponse } from 'next/server';

export function GET() {
  return NextResponse.json<IdentityProviderWellKnown>({
    provider_urls: [getUrl('/fed-cm/config.json')],
    accounts_endpoint: getUrl('/fed-cm/accounts'),
    login_url: getUrl('/fed-cm/login'),
  });
}

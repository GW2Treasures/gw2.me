import { getBaseUrl } from '@/lib/url';
import type { IdentityProviderWellKnown } from '@fedcm/server';
import { NextResponse } from 'next/server';

export function GET() {
  const baseUrl = getBaseUrl();

  return NextResponse.json<IdentityProviderWellKnown>({
    provider_urls: [new URL('/fed-cm/config.json', baseUrl)],
    accounts_endpoint: new URL('/fed-cm/accounts', baseUrl),
    login_url: new URL('/fed-cm/login', baseUrl),
  });
}

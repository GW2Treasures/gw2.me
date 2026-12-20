import { getUrl } from '@/lib/url';
import type { IdentityProviderWellKnown } from '@fedcm/server';
import { NextResponse } from 'next/server';

export async function GET() {
  return NextResponse.json<IdentityProviderWellKnown>({
    provider_urls: [await getUrl('/fed-cm/config.json')],
    accounts_endpoint: await getUrl('/fed-cm/accounts'),
    login_url: await getUrl('/fed-cm/login'),
  });
}

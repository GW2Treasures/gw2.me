import { NextResponse } from 'next/server';
import { getUrl } from '@/lib/url';

export async function GET() {
  const providerPage = await getUrl('/providers');

  return NextResponse.json({
    enroll: providerPage,
    manage: providerPage
  });
}

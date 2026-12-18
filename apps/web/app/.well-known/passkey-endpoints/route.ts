import { NextResponse } from 'next/server';
import { getUrl } from '@/lib/url';

export function GET() {
  const providerPage = getUrl('/providers');

  return NextResponse.json({
    enroll: providerPage,
    manage: providerPage
  });
}

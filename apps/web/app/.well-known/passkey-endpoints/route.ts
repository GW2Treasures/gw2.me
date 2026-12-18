import { NextResponse } from 'next/server';
import { getBaseUrl } from '@/lib/url';

export function GET() {
  const providerPage = new URL('/providers', getBaseUrl());

  return NextResponse.json({
    enroll: providerPage,
    manage: providerPage
  });
}

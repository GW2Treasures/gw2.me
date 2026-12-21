import { NextRequest, NextResponse } from 'next/server';
import { getUser } from '@/lib/session';
import accountIcon from './fed-cm-account.png';
import { getUrl } from '@/lib/url';
import { database } from '@/lib/database';
import { OAuth2Error, OAuth2ErrorCode } from '@/lib/oauth/error';
import { corsHeaders, type CorsOptions } from '@/lib/cors-header';
import { IdentityProviderAccountList, isValidWebIdentityRequest } from '@fedcm/server';
import { assert } from '@/lib/oauth/assert';

// FedCM requests include cookies; the browser requires credentialed CORS (also for errors, so the RP receives the error code)
const fedCmCors: CorsOptions = { credentials: true };

export async function GET(request: NextRequest): Promise<NextResponse<IdentityProviderAccountList>> {
  const db = await database();
  try {
    assert(isValidWebIdentityRequest(request), OAuth2ErrorCode.invalid_request, { description: 'Missing `Sec-Fetch-Dest: webidentity` header' });

    // get user
    const user = await getUser();
    assert(user, OAuth2ErrorCode.access_denied, { description: 'no session', httpStatus: 401 });

    // get approved applications that are not expired
    const approvedClients = await db.client.findMany({
      where: { application: { users: { some: { userId: user.id }}}},
      select: { id: true }
    });

    // respond with account
    return NextResponse.json({
      accounts: [{
        id: user.id,
        name: user.name,
        username: user.name,
        email: user.defaultEmail?.email,
        picture: await getUrl(accountIcon.src),
        approved_clients: approvedClients.map(({ id }) => id),
      }]
    }, { headers: corsHeaders(request, fedCmCors) });
  } catch(error) {
    if(error instanceof OAuth2Error) {
      return NextResponse.json({
        accounts: [],
        error: error.description
      }, { status: error.httpStatus ?? 400, headers: corsHeaders(request, fedCmCors) });
    }

    console.log('[fed-cm/accounts] error');
    console.log(error);

    return NextResponse.json(
      { accounts: [], error: 'Unknown error' },
      { status: 500, headers: corsHeaders(request, fedCmCors) }
    );
  }
}

import { NextResponse } from 'next/server';
import { database } from '@/lib/database';
import { deleteLoginErrorCookie, deleteSessionCookies, SessionCookieName } from '@/lib/cookie';
import { getSession } from '@/lib/session';
import { parseSessionToken } from '@/lib/session-token';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { getUrl } from '@/lib/url';
import { expiresAt } from '@/lib/date';

export async function POST() {
  const cookieStore = await cookies();

  // check if we even have a session to logout
  if(!cookieStore.has(SessionCookieName)) {
    redirect('/login');
  }

  // the proxy already verified or refreshed the session. If the refresh failed (e.g. a db error),
  // fall back to the session id from the refresh token, so the session doesn't stay valid after logging out.
  // (Any made-up token of a session already ends it in the proxy, so this doesn't allow more.)
  const sessionId = (await getSession())?.id ?? parseSessionToken(cookieStore.get(SessionCookieName)!.value)?.sessionId;

  const db = await database();
  // use deleteMany instead of delete so it doesn't fail if the session was already deleted (e.g. revoked)
  if(sessionId) {
    await db.userSession.deleteMany({ where: { id: sessionId }});
  }

  // delete session cookies
  await deleteSessionCookies(cookieStore);
  await deleteLoginErrorCookie(cookieStore);

  // set cookie to show logout notification
  cookieStore.set('logout', '1', { expires: expiresAt(5), httpOnly: true, path: '/login', secure: true });

  // redirect to login and show logout
  return NextResponse.redirect(
    await getUrl('/login'),
    { headers: { 'Set-Login': 'logged-out' }}
  );
}

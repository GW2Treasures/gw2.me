import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { deleteSessionCookies, LoginErrorCookieName, SessionCookieName } from '@/lib/cookie';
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

  // get the session id from the refresh token
  const sessionId = parseSessionToken(cookieStore.get(SessionCookieName)!.value)?.sessionId;

  // try to delete session in db if set
  // use deleteMany instead of delete so it doesn't fail if there is no matching session in db
  if(sessionId) {
    await db.userSession.deleteMany({ where: { id: sessionId }});
  }

  // delete session cookies
  deleteSessionCookies(cookieStore);
  cookieStore.delete(LoginErrorCookieName);

  // set cookie to show logout notification
  cookieStore.set('logout', '1', { expires: expiresAt(5), httpOnly: true, path: '/login', secure: true });

  // redirect to login and show logout
  return NextResponse.redirect(
    getUrl('/login'),
    { headers: { 'Set-Login': 'logged-out' }}
  );
}

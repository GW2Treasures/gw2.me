'use server';

import { FormState } from '@gw2treasures/ui/components/Form/Form';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { createAction } from '@/lib/actions';
import { deleteLoginErrorCookie, deleteSessionCookies, SessionCookieName } from '@/lib/cookie';
import { database } from '@/lib/database';
import { expiresAt } from '@/lib/date';
import { getSession } from '@/lib/session';
import { parseSessionToken } from '@/lib/session-token';

export const logout = createAction<FormState>(async function logout() {
  const cookieStore = await cookies();
  const refreshToken = cookieStore.get(SessionCookieName)?.value;

  // check if we even have a session to logout
  if(!refreshToken) {
    redirect('/login');
  }

  // the proxy already verified or refreshed the session. If the refresh failed (e.g. a db error),
  // fall back to the session id from the refresh token, so the session doesn't stay valid after logging out.
  // (Any made-up token of a session already ends it in the proxy, so this doesn't allow more.)
  const sessionId = (await getSession())?.id ?? parseSessionToken(refreshToken)?.sessionId;

  // use deleteMany instead of delete so it doesn't fail if the session was already deleted (e.g. revoked)
  if(sessionId) {
    const db = await database();
    await db.userSession.deleteMany({ where: { id: sessionId }});
  }

  // delete session cookies
  await deleteSessionCookies(cookieStore);
  await deleteLoginErrorCookie(cookieStore);

  // set cookie to show the logout notification and update the FedCM login status on the login page
  cookieStore.set('logout', '1', { expires: expiresAt(5), httpOnly: true, path: '/login', secure: true });

  redirect('/login');
});

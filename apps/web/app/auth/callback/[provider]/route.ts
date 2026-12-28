import { deleteLoginErrorCookie, LOGIN_REQUEST_LIFETIME, loginErrorCookie, loginStateCookieName, parseLoginStateCookie, userCookie } from '@/lib/cookie';
import { database } from '@/lib/database';
import { getActiveSession, getSession } from '@/lib/session';
import { createSession } from '@/lib/session-create';
import { Prisma, UserProviderRequestType } from '@gw2me/database';
import { getProvider } from '@/app/auth/providers';
import { LoginError } from '@/app/login/form';
import { randomBytes } from 'node:crypto';
import { cookies } from 'next/headers';
import { unstable_rethrow as rethrow } from 'next/navigation';
import { NextRequest, NextResponse, userAgent } from 'next/server';
import { handleNewEmail } from './email';
import { getUrl } from '@/lib/url';
import { getContinueUrl } from '@/lib/interstitials/continue-url';
import { isValidUsername } from '@/lib/username-rules';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest, { params }: RouteContext<'/auth/callback/[provider]'>) {
  const { provider: providerName } = await params;
  const cookieStore = await cookies();

  // get provider
  const provider = await getProvider(providerName);

  // make sure provider exists and is configured
  if(!provider) {
    console.error(`Invalid provider ${provider}`);
    cookieStore.set(await loginErrorCookie(LoginError.Unknown));
    return errorRedirect('/login');
  }

  // get state from querystring
  const { state, ...searchParams } = Object.fromEntries(new URL(request.url).searchParams.entries());

  if(!state) {
    cookieStore.set(await loginErrorCookie(LoginError.Unknown));
    return errorRedirect('/login');
  }

  // make sure the login was started in this browser (prevents login CSRF)
  const loginStateCookieValue = cookieStore.get(loginStateCookieName(state))?.value;
  const loginState = parseLoginStateCookie(loginStateCookieValue);

  if(loginStateCookieValue !== undefined) {
    cookieStore.delete({ name: loginStateCookieName(state), path: '/', secure: true });
  }

  if(!loginState) {
    console.error('Login state cookie missing or invalid');
    cookieStore.set(await loginErrorCookie(LoginError.Expired));

    // logged in users can only have been adding a provider, so send them back to the providers page
    return errorRedirect(await getSession() ? '/providers' : '/login');
  }

  // handle return url (`parseLoginStateCookie` only returns same-origin paths)
  const returnUrl = loginState.returnTo;

  let requestType: UserProviderRequestType | undefined;

  const db = await database();
  try {
    // get request from db and delete it, so it can only be used once
    const authRequest = await db.userProviderRequest.delete({
      where: { state, provider: provider.id }
    }).catch((error: unknown) => {
      // P2025: no request with this state (e.g. it was already used)
      if(error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
        throw new LoginCallbackError(LoginError.Expired, 'Login request not found');
      }

      throw error;
    });

    requestType = authRequest.type;

    // the login state cookie expires too, but that is only enforced by the browser
    if(authRequest.createdAt.valueOf() + LOGIN_REQUEST_LIFETIME * 1000 < Date.now()) {
      throw new LoginCallbackError(LoginError.Expired, 'Login request expired');
    }

    // only the user who started adding a provider can finish it, and only while their session is still active.
    // Otherwise a stolen session could be used to prepare a request that still works after the session was revoked.
    if(authRequest.type === UserProviderRequestType.add) {
      const activeSession = await getActiveSession();

      if(!activeSession || activeSession.userId !== authRequest.userId) {
        throw new LoginCallbackError(LoginError.Expired, 'Tried to add a provider without an active session of the user who started it');
      }
    }

    // get user profile from provider
    const profile = await provider.getUser({ searchParams, authRequest });

    // make sure username only contains valid characters
    profile.username = profile.username.replaceAll(/[^a-z0-9._-]+/gi, '');

    // build provider key
    const providerId = {
      provider: provider.id,
      providerAccountId: profile.accountId
    };

    // get existing user provider
    const existingProvider = await db.userProvider.findUnique({
      where: { provider_providerAccountId: providerId },
      select: { userId: true }
    });

    // get existing session so we can reuse it
    const existingSession = await getSession();

    let userId;

    if(existingProvider) {
      if(existingSession && existingSession.userId !== existingProvider.userId) {
        // TODO: just login as that user? show modal?
        throw new LoginCallbackError(LoginError.WrongUser, 'Already logged in as a different user (session does not match provider)');
      }

      // check that this is a provider for the user we are expecting (either login as existing user or add)
      if(authRequest.userId && authRequest.userId !== existingProvider.userId) {
        if(authRequest.type === 'add') {
          throw new LoginCallbackError(LoginError.WrongUser, 'Tried to add a provider that is already linked to a different user');
        }

        // TODO: show a modal letting the user choose a user?
        throw new LoginCallbackError(LoginError.WrongUser, 'Tried to login as a different user than expected (existing provider)');
      }

      // update provider
      await db.userProvider.update({
        where: { provider_providerAccountId: providerId },
        data: {
          displayName: profile.accountName,
          token: profile.token,
          usedAt: new Date(),
        }
      });

      // update emails in db
      handleNewEmail(existingProvider.userId, profile);

      userId = existingProvider.userId;
    } else {
      // this is a new provider

      // check if we are trying to login as a specific user
      if(authRequest.type === 'login' && authRequest.userId) {
        throw new LoginCallbackError(LoginError.WrongUser, 'Tried to login as a specific user with an unknown provider');
      }

      let user: Prisma.UserCreateNestedOneWithoutProvidersInput;

      // this is a new signup
      if(authRequest.type === 'login') {
        // if the username already exists in the db we append a random string
        const isUsernameTaken = await db.user.findFirst({ where: { name: profile.username }});
        const username = isUsernameTaken
          ? `${profile.username}-${randomBytes(4).toString('base64url')}`
          : profile.username;

        // create a new user when creating the provider in the db.
        // The username comes from the provider, so the user has to confirm it before any application can see it
        user = {
          create: {
            name: username,
            interstitials: {
              create: {
                type: 'ConfirmUsername',
                blocking: true,
                // suggest the original username instead of the one with the random string
                requestedUsername: isUsernameTaken && isValidUsername(profile.username) ? profile.username : undefined,
              }
            }
          }
        };
      } else {
        // this is a user adding a new login provider
        user = { connect: { id: authRequest.userId! }};
      }

      // try to find this account in db
      const { userId: newUserId } = await db.userProvider.create({
        data: {
          ...providerId,
          displayName: profile.accountName,
          token: profile.token,
          user,
          usedAt: new Date(),
        },
        select: { userId: true }
      });

      // update emails in db
      await handleNewEmail(newUserId, profile);

      userId = newUserId;
    }

    // replace the existing session with a new one, so a session id is never reused across logins
    // use deleteMany so this doesn't fail if the session was already deleted (e.g. revoked)
    if(existingSession) {
      await db.userSession.deleteMany({ where: { id: existingSession.id }});
    }

    // parse user-agent to set session name
    const { browser, os } = userAgent(request);
    const sessionName = browser && os ? `${browser.name} on ${os.name}` : 'Session';

    // create a new session (sets the session cookies)
    await createSession({
      info: sessionName,
      userId,
      providerType: providerId.provider,
      providerAccountId: providerId.providerAccountId
    });

    cookieStore.set(await userCookie(userId));
    deleteLoginErrorCookie(cookieStore);

    // redirect
    return NextResponse.redirect(
      await getUrl(authRequest.type === UserProviderRequestType.add ? returnUrl ?? '/providers' : getContinueUrl(returnUrl)),
      { headers: { 'Set-Login': 'logged-in' }}
    );
  } catch(error) {
    rethrow(error);

    console.error(error);

    // get error code if this was a LoginCallbackError
    const errorCode = error instanceof LoginCallbackError ? error.errorCode : LoginError.Unknown;

    // set error cookie
    cookieStore.set(await loginErrorCookie(errorCode));

    // redirect to return URL
    const redirectTo = returnUrl ?? (requestType === 'add' ? '/providers' : '/login');
    console.log('redirecting to', redirectTo);

    return errorRedirect(redirectTo);
  }
}

/**
 * Redirect after a failed login.
 * If the user isn't logged in (anymore), update the FedCM login status: the proxy doesn't send `Set-Login` on this route,
 * because it would override the `logged-in` of a successful login.
 */
async function errorRedirect(url: string) {
  return NextResponse.redirect(
    await getUrl(url),
    await getSession() ? undefined : { headers: { 'Set-Login': 'logged-out' }}
  );
}

class LoginCallbackError extends Error {
  constructor(public errorCode: LoginError, message: string) {
    super(message);
  }
}

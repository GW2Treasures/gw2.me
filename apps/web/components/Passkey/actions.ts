'use server';

import 'server-only';
import { getActiveSession, getUser } from '@/lib/session';
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  PublicKeyCredentialCreationOptionsJSON,
  PublicKeyCredentialRequestOptionsJSON,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type AuthenticationResponseJSON,
  type RegistrationResponseJSON
} from '@simplewebauthn/server';
import { generateUserID, isoBase64URL } from '@simplewebauthn/server/helpers';
import { createChallengeJwt, verifyChallengeJwt } from './challenge';
import { database } from '@/lib/database';
import { userAgent } from 'next/server';
import { cookies, headers } from 'next/headers';
import { getPreviousUser } from '@/app/login/form';
import { Passkey, Prisma, UserProviderType } from '@gw2me/database';
import { revalidatePath } from 'next/cache';
import { deleteLoginErrorCookie, userCookie } from '@/lib/cookie';
import { createSession } from '@/lib/session-create';
import { redirect } from 'next/navigation';
import aaguids from 'aaguids';
import { getRelyingParty } from './utils.server';
import { getSafeReturnTo } from '@/lib/return-to';
import { getContinueUrl } from '@/lib/interstitials/continue-url';
import { invalidUsernameMessage, isValidUsername, usernameTakenMessage } from '@/lib/username-rules';

export type RegistrationParams =
  | { type: 'add' }
  | { type: 'new', username: string };

export type RegistrationOptions = { options: PublicKeyCredentialCreationOptionsJSON, challenge: string };

export async function getRegistrationOptions(params: RegistrationParams): Promise<RegistrationOptions | { error: string }> {
  // check the username before the browser creates a passkey, otherwise the user is left with a passkey that doesn't work
  if(params.type === 'new') {
    if(!isValidUsername(params.username)) {
      return { error: invalidUsernameMessage };
    }

    // the username can still be taken until the registration is submitted, so `submitRegistration` handles this too
    const db = await database();
    const existingUser = await db.user.findUnique({
      where: { name: params.username },
      select: { id: true }
    });

    if(existingUser) {
      return { error: usernameTakenMessage };
    }
  }

  const user = params.type === 'add'
    ? await getCurrentUserForRegistration()
    : { name: params.username, webAuthnUserId: await generateUserID() };

  const { rpID, rpName } = await getRelyingParty();

  const options = await generateRegistrationOptions({
    rpID,
    rpName,
    userName: user.name,
    userID: user.webAuthnUserId,
    attestationType: 'none',
    timeout: 60000,
    excludeCredentials: user.existingPasskeys,
    authenticatorSelection: {
      residentKey: 'required',
      userVerification: 'required'
    },
    extensions: {
      credProps: true
    }
  });

  return { options, challenge: await createChallengeJwt(options) };
}

export interface AuthenticationOptionsParams {
  /** Allow passkeys of any user, even if a user is remembered. Required for immediate mode, which does not support `allowCredentials`. */
  ignoreRememberedUser?: boolean,
}

export async function getAuthenticationOptions({ ignoreRememberedUser }: AuthenticationOptionsParams = {}): Promise<{ options: PublicKeyCredentialRequestOptionsJSON, challenge: string }> {
  const { rpID } = await getRelyingParty();

  // if we know which user is trying to authenticate, we can limit the allowed credentials to their passkeys
  const rememberedUser = ignoreRememberedUser ? undefined : await getPreviousUser();
  const db = await database();
  const passkeys = rememberedUser
    ? await db.passkey.findMany({
        where: { userId: rememberedUser.id },
        select: { id: true, transports: true },
      })
    : undefined;

  // generate authentication options
  const options = await generateAuthenticationOptions({
    rpID,
    userVerification: 'required',
    allowCredentials: passkeys?.map(mapPasskeyToCredentials),
    timeout: 3 * 60 * 1000, // 3 minutes
  });

  return { options, challenge: await createChallengeJwt(options) };
}

/** Redirects if the registration was successful, only returns if there is an error to show to the user. */
export async function submitRegistration(params: RegistrationParams & { returnTo?: string }, challengeJwt: string, registration: RegistrationResponseJSON): Promise<{ error: string }> {
  const { origin, rpID } = await getRelyingParty();
  const { challenge, webAuthnUserId } = await verifyChallengeJwt(challengeJwt);

  const verification = await verifyRegistrationResponse({
    expectedChallenge: challenge,
    expectedOrigin: origin,
    expectedRPID: rpID,
    requireUserVerification: true,
    response: registration
  });

  if(!verification.verified || !verification.registrationInfo || !webAuthnUserId) {
    throw new Error('Verification failed');
  }

  const ua = userAgent({ headers: await headers() });

  // get the name of the session from the useragent
  const sessionDisplayName = ua.browser && ua.os ? `${ua.browser.name} on ${ua.os.name}` : undefined;

  // get the name of the passkey using either `credProps.authenticatorDisplayName` or the AAGUID
  const passkeyDisplayName = (registration.clientExtensionResults.credProps as { authenticatorDisplayName?: string })?.authenticatorDisplayName
    ?? aaguids[verification.registrationInfo.aaguid];

  let existingUserId: string | undefined;
  const db = await database();
  if(params.type === 'add') {
    // a revoked session must not be able to add a new login method
    const currentSession = await getActiveSession();

    if(!currentSession) {
      throw new Error('Not logged in');
    }

    const user = await db.user.findUniqueOrThrow({
      where: { id: currentSession.userId },
      select: { webAuthnUserId: true }
    });

    if (user.webAuthnUserId !== webAuthnUserId) {
      throw new Error('Internal Server Error', { cause: 'WebAuthn user ID mismatch' });
    }

    existingUserId = currentSession.userId;
  } else if(!isValidUsername(params.username)) {
    return { error: invalidUsernameMessage };
  }

  const { credential, credentialDeviceType, credentialBackedUp } = verification.registrationInfo;

  // create the user (if new) and the passkey in one transaction, so a failed registration doesn't leave a user without login behind
  const userId = await db.$transaction(async (tx) => {
    const userId = params.type === 'new'
      ? await createUser(tx, params.username, webAuthnUserId)
      : existingUserId!;

    await tx.userProvider.create({
      data: {
        displayName: passkeyDisplayName ?? sessionDisplayName ?? 'New Passkey',
        provider: 'passkey',
        providerAccountId: credential.id,
        userId,
        usedAt: new Date(),
        passkeyId: credential.id,
        passkey: {
          create: {
            webAuthnUserId,
            publicKey: credential.publicKey,
            counter: credential.counter,
            deviceType: credentialDeviceType,
            backedUp: credentialBackedUp,
            transports: credential.transports,
            userId,
          }
        },
      }
    });

    return userId;
  }).catch((e: unknown) => {
    if(e instanceof UsernameTakenError) {
      return undefined;
    }

    throw e;
  });

  if(!userId) {
    return { error: usernameTakenMessage };
  }

  // if this is a new user, login with the new passkey
  if(params.type === 'new') {
    await createSession({
      info: sessionDisplayName ?? 'Session',
      userId,
      providerType: UserProviderType.passkey,
      providerAccountId: credential.id,
    });

    const cookieStore = await cookies();
    cookieStore.set(await userCookie(userId));
    deleteLoginErrorCookie(cookieStore);
  }

  revalidatePath('/providers');
  // redirect
  // only allow same-origin paths for `returnTo` (prevents open redirects)
  redirect(params.type === 'add' ? getSafeReturnTo(params.returnTo) ?? '/providers' : getContinueUrl(params.returnTo));
}

class UsernameTakenError extends Error {}

async function createUser(tx: Prisma.TransactionClient, name: string, webAuthnUserId: string): Promise<string> {
  try {
    const user = await tx.user.create({ data: { name, webAuthnUserId }, select: { id: true }});
    return user.id;
  } catch(e) {
    // P2002: the name is used by another user
    if(e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
      throw new UsernameTakenError();
    }

    throw e;
  }
}

export type SubmitAuthenticationResult =
  | { success: true, acceptedCredentials: AllAcceptedCredentialsOptions, currentUserDetails: CurrentUserDetailsOptions }
  | { success: false, reason: 'unknown-credential', unknownCredential: UnknownCredentialOptions }
  | { success: false, reason: 'verification-failed' };

export async function submitAuthentication(challengeJwt: string, authentication: AuthenticationResponseJSON, { ignoreRememberedUser }: AuthenticationOptionsParams = {}): Promise<SubmitAuthenticationResult> {
  const { rpID, origin } = await getRelyingParty();
  const rememberedUser = ignoreRememberedUser ? undefined : await getPreviousUser();

  const db = await database();
  // get the used passkey from db
  const passkey = await db.passkey.findUnique({
    where: { id: authentication.id, userId: rememberedUser?.id },
    include: { user: { select: { name: true, webAuthnUserId: true }}}
  });

  if(!passkey) {
    return {
      success: false,
      reason: 'unknown-credential',
      unknownCredential: {
        credentialId: authentication.id,
        rpId: rpID,
      }
    };
  }

  // verify authentication response
  const { challenge } = await verifyChallengeJwt(challengeJwt);
  const { verified, authenticationInfo } = await verifyAuthenticationResponse({
    response: authentication,
    credential: {
      id: passkey.id,
      publicKey: passkey.publicKey,
      counter: Number(passkey.counter),
      transports: passkey.transports
    },
    expectedChallenge: challenge,
    expectedOrigin: origin,
    expectedRPID: rpID,
    requireUserVerification: true
  });

  if(!verified) {
    return {
      success: false,
      reason: 'verification-failed'
    };
  }

  // update counter and last used date for passkey
  await db.passkey.update({
    where: { id: passkey.id },
    data: {
      counter: authenticationInfo.newCounter,
      provider: { update: { usedAt: new Date() }}
    }
  });

  // parse user-agent to set session name
  const { browser, os } = userAgent({ headers: await headers() });
  const sessionName = browser && os ? `${browser.name} on ${os.name}` : 'Session';

  // create a new session (sets the session cookies)
  await createSession({
    info: sessionName,
    userId: passkey.userId,
    providerType: UserProviderType.passkey,
    providerAccountId: passkey.id,
  });

  const cookieStore = await cookies();
  cookieStore.set(await userCookie(passkey.userId));
  deleteLoginErrorCookie(cookieStore);

  // load all passkeys to signal known credentials to the browser
  const passkeys = await db.passkey.findMany({
    where: { userId: passkey.userId },
    select: { id: true }
  });

  return {
    success: true,
    acceptedCredentials: {
      userId: passkey.user.webAuthnUserId!,
      rpId: rpID,
      allAcceptedCredentialIds: passkeys.map(({ id }) => id)
    },
    currentUserDetails: {
      userId: passkey.user.webAuthnUserId!,
      rpId: rpID,
      displayName: '',
      name: passkey.user.name,
    }
  };
}

function mapPasskeyToCredentials({ id, transports }: Pick<Passkey, 'id' | 'transports'>) {
  return {
    id,
    transports,
  };
}


type UserForRegistration = {
  name: string,
  webAuthnUserId: Uint8Array<ArrayBuffer>,
  existingPasskeys?: Pick<Passkey, 'id' | 'transports'>[],
};

async function getCurrentUserForRegistration(): Promise<UserForRegistration> {
  const currentUser = await getUser();
  if(!currentUser) {
    throw new Error('Not logged in');
  }

  const db = await database();
  // get existing passkeys to exclude them from registration
  const existingPasskeys = await db.passkey.findMany({
    where: { userId: currentUser.id },
    select: { id: true, transports: true },
  });

  // get webAuthnUserId or generate a new one
  const webAuthnUserId = currentUser.webAuthnUserId
    ? isoBase64URL.toBuffer(currentUser.webAuthnUserId)
    : await generateUserID();

  // update user in db if webAuthnUserId is not set
  if (!currentUser.webAuthnUserId) {
    await db.user.update({
      where: { id: currentUser.id },
      data: { webAuthnUserId: isoBase64URL.fromBuffer(webAuthnUserId) }
    });
  }

  return { name: currentUser.name, webAuthnUserId, existingPasskeys };
}

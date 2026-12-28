'use server';

import { expiresAt } from '@/lib/date';
import { database } from '@/lib/database';
import { getSession } from '@/lib/session';
import { isString } from '@gw2treasures/helper/is';
import { generateCode } from '@/lib/token';
import { Authorization, AuthorizationRequestState, AuthorizationRequestType, AuthorizationType, SharedAccountState } from '@gw2me/database';
import { redirect } from 'next/navigation';
import { areScopes, hasGW2Scopes, isScope } from '@/lib/scope';
import { Scope } from '@gw2me/client';
import { FormState } from '@gw2treasures/ui/components/Form/Form';
import { createRedirectUrl } from '@/lib/redirectUrl';
import { cookies } from 'next/headers';
import { deleteLegacyUserCookie, userCookie } from '@/lib/cookie';
import { getFormDataString } from '@/lib/form-data';
import { cancelAuthorizationRequest } from '../helper';
import { AuthorizationRequest } from '../types';
import { OAuth2ErrorCode } from '@/lib/oauth/error';
import { notExpired } from '@/lib/db/helper';
import { normalizeScopes } from '@/app/(authorize)/oauth2/authorize/validate';
import { FEDCM_REDIRECT_URI_MARKER } from '@/lib/oauth/fed-cm';
import { getPendingInterstitial } from '@/lib/interstitials';

export interface AuthorizeActionParams {
  clientId: string,
  redirect_uri: string,
  scopes: Scope[],
  state?: string,
  codeChallenge?: string,
}

export async function authorize(id: string, _: FormState, formData: FormData): Promise<FormState> {
  // get account ids from form
  const accountIds = formData.getAll('accounts').filter(isString);
  const sharedAccountIds = formData.getAll('sharedAccounts').filter(isString);

  // get email id from form
  const emailId = getFormDataString(formData, 'email');

  // get session
  const session = await getSession();

  if(session) {
    // make sure user cookie is set for better login flow later
    const cookieStore = await cookies();
    cookieStore.set(await userCookie(session.userId));
    await deleteLegacyUserCookie(cookieStore);
  }

  return authorizeInternal(id, accountIds, sharedAccountIds, emailId);
}

export async function authorizeInternal(
  id: string,
  accountIds: string[],
  sharedAccountIds: string[],
  emailId: string | undefined | null
): Promise<{ error: string }> {
  const db = await database();
  // get authorization request
  const authorizationRequest = await db.authorizationRequest.findUnique({
    where: { id, state: 'Pending', ...notExpired() },
    include: { client: { select: { applicationId: true }}}
  }) as (AuthorizationRequest & ({ client: { applicationId: string }})) | null;

  if(!authorizationRequest) {
    return { error: 'Authorization request not found' };
  }


  // get session and verify
  const session = await getSession();

  if(!session) {
    return { error: 'Not logged in' };
  }

  // never issue a code while a blocking interstitial is pending, the authorize page shows it
  if(await getPendingInterstitial(session.userId, { blockingOnly: true })) {
    return redirect(`/authorize/${id}`);
  }


  // unique "applicationGrant" identifier
  const applicationGrantIdentifier = {
    userId_applicationId: { userId: session.userId, applicationId: authorizationRequest.client.applicationId }
  };


  // get scopes
  const requestedScopes = authorizationRequest.data.scope.split(' ');

  // never store unknown scopes, they could become valid scopes later without the user having consented to them
  if(!areScopes(requestedScopes)) {
    return { error: 'Invalid scope' };
  }

  const scopeSet = new Set(requestedScopes);

  // include previously granted scopes
  if(authorizationRequest.data.include_granted_scopes) {
    // get app grant
    const appGrant = await db.applicationGrant.findUnique({
      select: { scope: true },
      where: applicationGrantIdentifier
    });

    // add scopes
    // add scopes (ignoring unknown scopes that might have been stored previously)
    appGrant?.scope.filter(isScope).forEach((scope) => scopeSet.add(scope));
  }

  // normalize scopes (for example add `accounts` if any `gw2:*` scope is included),
  // so the stored scopes match the scopes shown on the consent screen
  normalizeScopes(scopeSet);
  const scopes = Array.from(scopeSet);


  // verify at least one account was selected
  if((hasGW2Scopes(scopes) || scopes.includes(Scope.Accounts)) && accountIds.length + sharedAccountIds.length === 0) {
    return { error: 'At least one account has to be selected.' };
  }

  console.log({ accountIds, sharedAccountIds });

  // verify email was selected
  if(scopes.includes(Scope.Email) && !emailId) {
    return { error: 'Email has to be selected' };
  }

  // deduplicate ids so they can be compared to the number of matching rows
  accountIds = Array.from(new Set(accountIds));
  sharedAccountIds = Array.from(new Set(sharedAccountIds));

  // the app requested to only receive verified accounts
  const verifiedAccountsOnly = scopes.includes(Scope.Accounts_Verified) && authorizationRequest.data.verified_accounts_only === 'true';

  if(verifiedAccountsOnly && sharedAccountIds.length > 0) {
    return { error: 'Only verified accounts can be selected.' };
  }

  // verify that all selected accounts, shared accounts and the email belong to the current user
  const [ownedAccounts, activeSharedAccounts, ownedEmails] = await Promise.all([
    accountIds.length > 0
      ? db.account.count({ where: { id: { in: accountIds }, userId: session.userId, ...(verifiedAccountsOnly ? { verified: true } : {}) }})
      : 0,
    sharedAccountIds.length > 0
      ? db.sharedAccount.count({ where: { id: { in: sharedAccountIds }, userId: session.userId, state: SharedAccountState.Active }})
      : 0,
    emailId
      ? db.userEmail.count({ where: { id: emailId, userId: session.userId }})
      : 0,
  ]);

  if(ownedAccounts !== accountIds.length || activeSharedAccounts !== sharedAccountIds.length) {
    return { error: verifiedAccountsOnly ? 'Only verified accounts can be selected.' : 'Invalid account selected.' };
  }

  if(emailId && ownedEmails !== 1) {
    return { error: 'Invalid email selected.' };
  }


  let authorization: Authorization;

  try {
    const identifier = {
      type: AuthorizationType.Code,
      clientId: authorizationRequest.clientId,
      userId: session.userId
    };

    [, authorization] = await db.$transaction([
      // create or update applicationGrant
      db.applicationGrant.upsert({
        where: applicationGrantIdentifier,
        create: {
          ...applicationGrantIdentifier.userId_applicationId,
          scope: scopes,
          accounts: { connect: accountIds.map((id) => ({ id })) },
          sharedAccounts: { connect: sharedAccountIds.map((id) => ({ id })) },
          emailId,
        },
        update: {
          scope: scopes,
          // accounts can only be selected if the `accounts` scope is requested,
          // otherwise keep the previous selection, because it is still used by existing tokens
          ...(scopes.includes(Scope.Accounts) ? {
            accounts: { set: accountIds.map((id) => ({ id })) },
            sharedAccounts: { set: sharedAccountIds.map((id) => ({ id })) },
          } : {}),
          emailId
        }
      }),

      // create code authorization in db
      db.authorization.create({
        data: {
          ...identifier,
          applicationId: authorizationRequest.client.applicationId,
          scope: scopes,
          // bind the code to the redirect_uri (RFC 6749 §4.1.3), FedCM has no redirect_uri
          redirectUri: authorizationRequest.type !== 'FedCM' ? authorizationRequest.data.redirect_uri : FEDCM_REDIRECT_URI_MARKER,
          codeChallenge: authorizationRequest.data.code_challenge_method ? `${authorizationRequest.data.code_challenge_method}:${authorizationRequest.data.code_challenge}` : null,
          dpopJkt: authorizationRequest.type !== 'FedCM' ? authorizationRequest.data.dpop_jkt : '',
          token: generateCode(),
          expiresAt: expiresAt(60),
        },
      }),

      // set pending authorization request to authorized
      db.authorizationRequest.update({
        where: { id },
        data: {
          state: AuthorizationRequestState.Authorized,
          userId: session.userId,
        },
      }),
    ]);
  } catch(error) {
    console.log(error);

    return { error: 'Authorization failed' };
  }

  switch(authorizationRequest.type) {
    case AuthorizationRequestType.OAuth2:
    case AuthorizationRequestType.OAuth2_PAR: {
      // create redirect url for app
      const url = await createRedirectUrl(authorizationRequest.data.redirect_uri, {
        state: authorizationRequest.data.state,
        code: authorization.token,
      });

      // redirect back to app
      return redirect(url.toString());
    }

    case AuthorizationRequestType.FedCM: {
      // redirect user to page that calls `IdentityProvider.resolve(code)`
      return redirect(`/fed-cm/authorize?code=${encodeURIComponent(authorization.token)}`);
    }
  }
}

export async function cancelAuthorization(id: string) {
  // set the authorization request to canceled so it can't be used anymore
  const authRequest = await cancelAuthorizationRequest(id);

  // redirect user
  switch(authRequest.type) {
    case AuthorizationRequestType.OAuth2:
    case AuthorizationRequestType.OAuth2_PAR: {
      const data = authRequest.data;

      // create redirect url for app
      const cancelUrl = await createRedirectUrl(data.redirect_uri, {
        state: data.state,
        error: OAuth2ErrorCode.access_denied,
        error_description: 'user canceled authorization',
      });

      // redirect back to app
      return redirect(cancelUrl.toString());
    }

    case AuthorizationRequestType.FedCM: {
      // redirecting the user to /fed-cm/authorize without a code query parameter will call `IdentityProvider.close()`
      return redirect('/fed-cm/authorize');
    }
  }
}

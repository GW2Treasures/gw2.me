'use server';

import { database } from '@/lib/database';
import { getSessionOrRedirect } from '@/lib/session';
import { getUrl } from '@/lib/url';
import { UserProviderRequestType } from '@gw2me/database';
import { getProvider } from '@/app/auth/providers';
import { createHash, randomBytes } from 'node:crypto';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

import { FormState } from '@gw2treasures/ui/components/Form/Form';
import { getFormDataString } from '@/lib/form-data';
import { loginStateCookie } from '@/lib/cookie';
import { getSafeReturnTo } from '@/lib/return-to';

export interface LoginOptions {
  returnTo?: string,
  userId?: string,
}

export async function login(type: UserProviderRequestType, options: LoginOptions, _prevState: FormState, payload: FormData): Promise<FormState> {
  const provider = getFormDataString(payload, 'provider');

  // get provider config
  const providerConfig = provider ? await getProvider(provider) : undefined;

  // make sure provider exists and is configured
  if(!providerConfig) {
    console.error(`Invalid provider ${provider}`);

    return { error: 'Invalid provider' };
  }

  // build callback url
  const redirect_uri = (await getUrl(`/auth/callback/${providerConfig.id}`)).toString();

  // the userId that tries to authorize. This is either set when logging in as a previous logged in user,
  // or when adding additional providers. If the userId doesn't match in the callback we will reject the auth request.
  let userId: string | undefined = options.userId;

  // if this is a 'add' request make sure the user is logged in
  if(type === UserProviderRequestType.add) {
    const session = await getSessionOrRedirect();

    userId = session.userId;
  }

  // generate state
  const state = randomBytes(16).toString('base64url');

  // bind the state to this browser (prevents login CSRF) and remember where to return to after login
  // `options` are bound action arguments sent by the client, so only allow same-origin paths for `returnTo`
  (await cookies()).set(loginStateCookie(state, getSafeReturnTo(options.returnTo)));

  // generate PKCE verifier and challenge
  const pkce = providerConfig.supportsPKCE ? generatePKCEParameters() : undefined;

  const db = await database();
  // store auth request in db so we can later verify the state and code challenge and append additional data
  await db.userProviderRequest.create({
    data: {
      provider: providerConfig.id,
      type,
      userId,
      state,
      redirect_uri,
      code_verifier: pkce?.code_verifier,
    },
    select: { id: true }
  });

  // build auth url for provider
  const authUrl = providerConfig.getAuthUrl({
    state,
    redirect_uri,
    code_challenge: pkce?.code_challenge,
    code_challenge_method: pkce?.code_challenge_method,
    prompt: type === 'add'
  });

  // redirect to provider
  console.log('redirecting to', authUrl);
  redirect(authUrl);
}

function generatePKCEParameters() {
  const code_verifier = randomBytes(32).toString('base64url');
  const code_challenge_method = 'S256';
  const code_challenge = createHash('sha256').update(code_verifier).digest('base64url');

  return { code_verifier, code_challenge_method, code_challenge };
}

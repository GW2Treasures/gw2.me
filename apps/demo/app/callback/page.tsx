import { createDPoPJwt, getCallback, getGw2Me, getPKCEPair } from '@/lib/client';
import { nextSearchParamsToURLSearchParams, SearchParams } from '@/lib/next';
import { TokenResponse } from '@gw2me/client';
import { LinkButton } from '@gw2treasures/ui/components/Form/Button';
import { Icon } from '@gw2treasures/ui';
import { Metadata } from 'next';
import { unstable_rethrow as rethrow } from 'next/navigation';
import { Suspense } from 'react';

async function getToken(code: string, isDPoP: boolean) {
  const { code_verifier } = await getPKCEPair();
  const gw2me = await getGw2Me();

  return gw2me.getAccessToken({
    code,
    code_verifier,
    redirect_uri: await getCallback(isDPoP),
    dpop: isDPoP ? createDPoPJwt : undefined,
  });
}

export default function CallbackPage({ searchParams }: PageProps<'/callback'>) {
  return (
    <Suspense fallback={<Icon icon="loading"/>}>
      <Callback searchParams={searchParams}/>
    </Suspense>
  );
}

async function Callback({ searchParams }: Pick<PageProps<'/callback'>, 'searchParams'>) {
  const data = await parseSearchParams(await searchParams);

  return (
    <div>
      <pre>{JSON.stringify(data, undefined, '  ')}</pre>

      {!('access_token' in data) ? (
        <LinkButton href="/">Back</LinkButton>
      ) : (
        <LinkButton href={`/token?access_token=${data.access_token}&refresh_token=${data.refresh_token}&token_type=${data.token_type}`} external>Continue</LinkButton>
      )}
    </div>
  );
}

export const metadata: Metadata = {
  title: 'OAuth2 Callback'
};

async function parseSearchParams(searchParams: SearchParams): Promise<TokenResponse | { error: string }> {
  const params = nextSearchParamsToURLSearchParams(searchParams);
  const gw2me = await getGw2Me();

  try {
    const { code } = gw2me.parseAuthorizationResponseSearchParams(params);
    return await getToken(code, params.has('dpop'));
  } catch(e) {
    // don't swallow errors Next.js uses internally
    rethrow(e);

    return { error: String(e) };
  }
}

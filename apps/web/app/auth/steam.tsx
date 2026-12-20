import { UserProviderType } from '@gw2me/database';
import { ProviderConfig, getJsonIfOk } from './providers';
import { env } from '@/lib/env';
import { getSteamReturnTo, STEAM_OPENID_ENDPOINT, verifySteamAssertion } from './steam-openid';

export async function steam(): Promise<ProviderConfig | undefined> {
  const apiKey = await env('STEAM_API_KEY', { optional: true });

  // make sure steam is configured
  if(!apiKey) {
    console.log('Steam integration disabled, not configured');
    return undefined;
  }

  return {
    id: UserProviderType.steam,
    supportsPKCE: false,

    getAuthUrl({ redirect_uri, state }) {
      const return_to = new URL(getSteamReturnTo(redirect_uri, state));

      // build search params url
      const searchParams = new URLSearchParams({
        'openid.mode': 'checkid_setup',
        'openid.ns': 'http://specs.openid.net/auth/2.0',
        'openid.identity': 'http://specs.openid.net/auth/2.0/identifier_select',
        'openid.claimed_id': 'http://specs.openid.net/auth/2.0/identifier_select',
        'openid.return_to': return_to.toString(),
        'openid.realm': return_to.origin,
      });

      // redirect to steam
      return `${STEAM_OPENID_ENDPOINT}?${searchParams.toString()}`;
    },

    async getUser({ searchParams, authRequest }) {
      // make sure the assertion was issued by steam for this login request before verifying the signature
      const steamId = verifySteamAssertion(searchParams, authRequest);

      // verify the signature of the response with steam
      const verifySearchParams = new URLSearchParams(searchParams as Record<string, string>);
      verifySearchParams.delete('state');
      verifySearchParams.set('openid.mode', 'check_authentication');

      const verifyResponse = await fetch(`${STEAM_OPENID_ENDPOINT}?${verifySearchParams.toString()}`).then((r) => r.text());

      if(verifyResponse !== 'ns:http://specs.openid.net/auth/2.0\nis_valid:true\n') {
        throw new Error('Invalid openid authorization');
      }

      const data = await fetch(`https://api.steampowered.com/ISteamUser/GetPlayerSummaries/v0002/?key=${apiKey}&steamids=${steamId}`).then(getJsonIfOk) as { response: { players: [{ steamid: string, personaname: string }] }};
      const profile = data.response.players[0];

      return {
        accountId: profile.steamid,
        accountName: profile.personaname,
        username: profile.personaname,
        token: {},
      };
    }
  };
}


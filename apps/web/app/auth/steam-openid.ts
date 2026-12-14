export const STEAM_OPENID_ENDPOINT = 'https://steamcommunity.com/openid/login';
const OPENID_NS = 'http://specs.openid.net/auth/2.0';

/** Fields that have to be covered by the signature of the positive assertion */
const REQUIRED_SIGNED_FIELDS = ['op_endpoint', 'claimed_id', 'identity', 'return_to', 'response_nonce', 'assoc_handle'];

/** Builds the `openid.return_to` URL used for the steam login request. */
export function getSteamReturnTo(redirect_uri: string, state: string): string {
  const return_to = new URL(redirect_uri);
  return_to.searchParams.append('state', state);

  return return_to.toString();
}

/**
 * Verifies that the OpenID positive assertion was issued for this specific login request.
 *
 * `check_authentication` only verifies that steam signed the assertion, not that it was meant for gw2.me.
 * Without these checks an assertion issued to any other relying party could be replayed to log in as that user.
 *
 * @see https://openid.net/specs/openid-authentication-2_0.html#verification
 * @returns The steam id of the authenticated user
 */
export function verifySteamAssertion(
  searchParams: Record<string, string | undefined>,
  { redirect_uri, state }: { redirect_uri: string, state: string },
): string {
  // must be a positive OpenID 2.0 assertion
  if(searchParams['openid.ns'] !== OPENID_NS || searchParams['openid.mode'] !== 'id_res') {
    throw new Error('Invalid openid response');
  }

  // must be issued by steam
  if(searchParams['openid.op_endpoint'] !== STEAM_OPENID_ENDPOINT) {
    throw new Error('Invalid openid.op_endpoint');
  }

  // must be issued for this login request (https://openid.net/specs/openid-authentication-2_0.html#verify_return_to)
  if(searchParams['openid.return_to'] !== getSteamReturnTo(redirect_uri, state)) {
    throw new Error('Invalid openid.return_to');
  }

  // all security relevant fields have to be signed
  const signed = new Set(searchParams['openid.signed']?.split(',') ?? []);
  if(!REQUIRED_SIGNED_FIELDS.every((field) => signed.has(field))) {
    throw new Error('Missing signed fields in openid response');
  }

  // claimed_id and identity must be the same steam id
  const claimedId = searchParams['openid.claimed_id'];
  const steamId = claimedId?.match(/^https?:\/\/steamcommunity\.com\/openid\/id\/(\d+)$/)?.[1];

  if(!steamId || searchParams['openid.identity'] !== claimedId) {
    throw new Error('Invalid openid.claimed_id');
  }

  return steamId;
}

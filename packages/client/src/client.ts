import { Gw2MeApi, type ApiOptions } from './api.js';
import { Gw2MeError, Gw2MeOAuthError } from './error.js';
import { Gw2MeFedCM } from './fed-cm.js';
import { type ClientInfo, type DPoPCallback, type Options, Scope } from './types.js';
import { jsonOrError } from './util.js';

export interface AuthorizationUrlParams {
  redirect_uri: string,
  scopes: Scope[],
  state?: string,
  code_challenge?: string,
  code_challenge_method?: 'S256',
  dpop_jkt?: string,
  prompt?: 'none' | 'consent',
  include_granted_scopes?: boolean,
  verified_accounts_only?: boolean,
}

export interface PushedAuthorizationRequestParams extends AuthorizationUrlParams {
  dpop?: DPoPCallback,
}

export interface AuthorizationUrlRequestUriParams {
  request_uri: string,
}

export type TokenType = 'Bearer' | 'DPoP';

export interface AuthTokenParams {
  code: string,
  redirect_uri: string,
  code_verifier?: string,
  dpop?: DPoPCallback,
}

export interface RefreshTokenParams {
  refresh_token: string,
  dpop?: DPoPCallback,
}

export interface TokenResponse {
  access_token: string,
  issued_token_type: 'urn:ietf:params:oauth:token-type:access_token',
  token_type: TokenType,
  expires_in: number,
  refresh_token?: string,
  scope: string,
}

export interface RevokeTokenParams {
  token: string,
}

export interface IntrospectTokenParams {
  token: string,
}

// eslint-disable-next-line @typescript-eslint/no-namespace
export namespace IntrospectTokenResponse {
  export interface Inactive {
    active: false,
  }

  // eslint-disable-next-line @typescript-eslint/no-namespace
  export namespace Active {
    export interface Common {
      active: true,
      scope: string,
      client_id: string,
      /** The id of the user the token was issued for (only included if the token has the `identify` scope) */
      sub?: string,
      /** The issuer of the token */
      iss: string,
      exp?: number,
    }

    /** Active bearer access token */
    export interface Bearer extends Common {
      token_type: 'Bearer',
    }

    /** Active DPoP-bound access token */
    export interface DPoP extends Common {
      token_type: 'DPoP',
      cnf: { jkt: string },
    }

    /** Active refresh token (has no `token_type`, as it is not an access token) */
    export interface RefreshToken extends Common {
      token_type?: undefined,
    }
  }

  export type Active = Active.Bearer | Active.DPoP | Active.RefreshToken;
}

export type IntrospectTokenResponse =
  | IntrospectTokenResponse.Inactive
  | IntrospectTokenResponse.Active;

export interface PushedAuthorizationRequestResponse {
  request_uri: string,
  expires_in: number,
}

export class Gw2MeClient {
  #client: ClientInfo;
  #fedCM;

  constructor(client: ClientInfo, private options?: Partial<Options> | undefined) {
    this.#client = client;
    this.#fedCM = new Gw2MeFedCM(this.#getUrl('/fed-cm/config.json'), client.client_id);
  }

  #getUrl(url: string) {
    return new URL(url, this.options?.url || 'https://gw2.me/');
  }

  #getAuthorizationHeader() {
    if(!this.#client.client_secret) {
      throw new Gw2MeError('client_secret is required');
    }

    return `Basic ${btoa(`${this.#client.client_id}:${this.#client.client_secret}`)}`;
  }

  /**
   * Generate an authorization URL with the given parameters you can navigate the user to in order to start the authorization code flow.
   * @see https://gw2.me/dev/docs/access-tokens#user-authorization
   */
  public getAuthorizationUrl(params: AuthorizationUrlParams | AuthorizationUrlRequestUriParams): string {
    const urlParams = 'request_uri' in params
      ? new URLSearchParams({
          client_id: this.#client.client_id,
          response_type: 'code',
          request_uri: params.request_uri
        })
      : constructAuthorizationParams(this.#client.client_id, params);

    return this.#getUrl(`/oauth2/authorize?${urlParams.toString()}`).toString();
  }

  /**
   * Create a pushed authorization request (PAR) with the given parameters.
   * The returned `request_uri` can the be passed to {@link getAuthorizationUrl} to start the authorization code flow.
   * @see https://gw2.me/dev/docs/access-tokens#par
   */
  public async pushAuthorizationRequest(params: PushedAuthorizationRequestParams): Promise<PushedAuthorizationRequestResponse> {
    const url = this.#getUrl('/oauth2/par');
    const headers: Record<string, string> = { 'Content-Type': 'application/x-www-form-urlencoded' };

    // use DPoP if key pair is provided
    if(params.dpop) {
      // generate DPoP proof
      headers.DPoP = await params.dpop({ htm: 'POST', htu: url.toString() });
    }

    // create params
    const urlParams = constructAuthorizationParams(this.#client.client_id, params);

    // use authorization for confidential clients
    if(this.#client.client_secret) {
      headers.Authorization = this.#getAuthorizationHeader();
    }

    // send PAR
    const response: PushedAuthorizationRequestResponse = await fetch(url, {
      method: 'POST',
      headers,
      body: urlParams,
      cache: 'no-store',
    }).then(jsonOrError<PushedAuthorizationRequestResponse>);

    return response;
  }

  /**
   * Exchanges an authorization code for an access token.
   * @see https://gw2.me/dev/docs/access-tokens#access-token
   */
  async getAccessToken({ code, redirect_uri, code_verifier, dpop }: AuthTokenParams): Promise<TokenResponse> {
    const data = new URLSearchParams({
      grant_type: 'authorization_code',
      code, client_id: this.#client.client_id, redirect_uri,
    });

    const headers: Record<string, string> = { 'Content-Type': 'application/x-www-form-urlencoded' };

    if(this.#client.client_secret) {
      headers.Authorization = this.#getAuthorizationHeader();
    }

    if(code_verifier) {
      data.set('code_verifier', code_verifier);
    }

    const url = this.#getUrl('/api/token');

    if(dpop) {
      headers.DPoP = await dpop({
        htm: 'POST',
        htu: url.toString(),
      });
    }

    const token = await fetch(url, {
      method: 'POST',
      headers,
      body: data,
      cache: 'no-store'
    }).then(jsonOrError<TokenResponse>);

    return token;
  }

  /**
   * Use a refresh token to get a new access token.
   * @see https://gw2.me/dev/docs/refresh-tokens
   */
  async refreshToken({ refresh_token, dpop }: RefreshTokenParams): Promise<TokenResponse> {
    const data = new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token, client_id: this.#client.client_id,
    });

    const headers: Record<string, string> = {
      'Content-Type': 'application/x-www-form-urlencoded',
    };

    if(this.#client.client_secret) {
      headers['Authorization'] = this.#getAuthorizationHeader();
    }

    const url = this.#getUrl('/api/token');

    if(dpop) {
      headers.DPoP = await dpop({
        htm: 'POST',
        htu: url.toString(),
      });
    }

    const token = await fetch(url, {
      method: 'POST',
      headers,
      body: data,
      cache: 'no-store',
    }).then(jsonOrError<TokenResponse>);

    return token;
  }

  /**
   * Revokes an access or refresh token, making it invalid for further use.
   */
  async revokeToken({ token }: RevokeTokenParams): Promise<void> {
    const body = new URLSearchParams({ token });

    const headers: Record<string, string> = { 'Content-Type': 'application/x-www-form-urlencoded' };

    if(this.#client.client_secret) {
      headers.Authorization = this.#getAuthorizationHeader();
    }

    await fetch(this.#getUrl('/api/token/revoke'), {
      method: 'POST',
      cache: 'no-store',
      headers,
      body,
    }).then(jsonOrError);
  }

  /**
   * Fetch metadata about an access or refresh token.
   */
  async introspectToken({ token }: IntrospectTokenParams): Promise<IntrospectTokenResponse> {
    const body = new URLSearchParams({ token });

    const headers: Record<string, string> = { 'Content-Type': 'application/x-www-form-urlencoded' };

    if(this.#client.client_secret) {
      headers.Authorization = this.#getAuthorizationHeader();
    }

    const response = await fetch(this.#getUrl('/api/token/introspect'), {
      method: 'POST',
      cache: 'no-store',
      headers,
      body,
    }).then(jsonOrError<IntrospectTokenResponse>);

    return response;
  }

  /**
   * Parses the search params received from gw2.me on the redirect url (code and state).
   * If gw2.me returned an error response, this will throw an error.
   *
   * @returns The code and optional state.
   */
  parseAuthorizationResponseSearchParams(searchParams: URLSearchParams): { code: string, state: string | undefined } {
    // make sure searchParams have iss set (see RFC 9207)
    const expectedIssuer = this.#getUrl('/').origin;
    const receivedIssuer = searchParams.get('iss');

    if(!receivedIssuer) {
      throw new Gw2MeError('Issuer Identifier verification failed: parameter `iss` is missing');
    }

    if(receivedIssuer !== expectedIssuer) {
      throw new Gw2MeError(`Issuer Identifier verification failed: expected "${expectedIssuer}", got "${receivedIssuer}"`);
    }

    // check if `error` (and `error_description`/`error_uri` are set)
    const error = searchParams.get('error');
    if(error) {
      const error_description = searchParams.get('error_description') ?? undefined;
      const error_uri = searchParams.get('error_uri') ?? undefined;

      throw new Gw2MeOAuthError(error, error_description, error_uri);
    }

    // get the code
    const code = searchParams.get('code');
    if(!code) {
      throw new Gw2MeError('Parameter `code` is missing');
    }

    // get state if set
    const state = searchParams.get('state') || undefined;

    return { code, state };
  }

  /**
   * Access the gw2.me API.
   */
  api(access_token: string, options?: Partial<Omit<ApiOptions, keyof Options>>): Gw2MeApi {
    return new Gw2MeApi(access_token, { ...this.options, ...options });
  }

  /**
   * Use Federated Credential Management (FedCM) to sign in users.
   * @see https://gw2.me/dev/docs/fed-cm
   */
  get fedCM(): Gw2MeFedCM {
    return this.#fedCM;
  }
}

function constructAuthorizationParams(client_id: string, {
  redirect_uri,
  scopes,
  state,
  code_challenge,
  code_challenge_method,
  dpop_jkt,
  prompt,
  include_granted_scopes,
  verified_accounts_only,
}: AuthorizationUrlParams) {
  const params = new URLSearchParams({
    client_id,
    response_type: 'code',
    redirect_uri,
    scope: scopes.join(' ')
  });

  if(state) {
    params.append('state', state);
  }

  if(code_challenge && code_challenge_method) {
    params.append('code_challenge', code_challenge);
    params.append('code_challenge_method', code_challenge_method);
  }

  if(dpop_jkt) {
    params.append('dpop_jkt', dpop_jkt);
  }

  if(prompt) {
    params.append('prompt', prompt);
  }

  if(include_granted_scopes) {
    params.append('include_granted_scopes', 'true');
  }

  if(verified_accounts_only) {
    params.append('verified_accounts_only', 'true');
  }

  return params;
}

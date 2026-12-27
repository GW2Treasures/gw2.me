import { fetchWithDPoP, type FetchWithDPoPInit } from './fetch-dpop.js';
import type { DPoPCallback, Options } from './types.js';
import { jsonOrError, okOrError } from './util.js';

export interface UserResponse {
  sub: string,
  user: {
    id: string,
    name: string,
    email?: string,
    emailVerified?: boolean,
  },
  settings?: unknown,
}

export interface AccountsResponse {
  accounts: {
    id: string,
    name: string,
    shared: boolean,
    verified?: boolean,
    displayName?: string | null,
  }[],
}

export interface SubtokenOptions {
  permissions?: string[],
}

export interface SubtokenResponse {
  subtoken: string,
  expiresAt: string,
}

export interface ApiOptions extends Options {
  dpop?: DPoPCallback,
}

export class Gw2MeApi {
  constructor(private access_token: string, private options?: Partial<ApiOptions> | undefined) {}

  /**
   * Fetches information about the current user. Requires the `identify` scope.
   * @see https://gw2.me/dev/docs/users
   */
  user(): Promise<UserResponse> {
    return this.#fetch('api/user')
      .then(jsonOrError<UserResponse>);
  }

  /**
   * Stores user-specific settings.
   * @see https://gw2.me/dev/docs/users#settings
   */
  saveSettings(settings: unknown): Promise<void> {
    return this.#fetch('api/user/settings', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(settings) })
      .then(okOrError);
  }

  /**
   * Fetches the Guild Wars 2 accounts linked to the current user. Requires the `accounts` scope.
   * @see https://gw2.me/dev/docs/gw2-api#accounts
   */
  accounts(): Promise<AccountsResponse> {
    return this.#fetch('api/accounts')
      .then(jsonOrError<AccountsResponse>);
  }

  /**
   * Generates a subtoken that can be used to authenticate to the Guild Wars 2 API.
   * @see https://gw2.me/dev/docs/gw2-api#subtoken
   */
  subtoken(accountId: string, options?: SubtokenOptions): Promise<SubtokenResponse> {
    const url = this.#getUrl(`api/accounts/${encodeURIComponent(accountId)}/subtoken`);

    if(options?.permissions) {
      url.searchParams.set('permissions', options.permissions.join(','));
    }

    return this.#fetch(url)
      .then(jsonOrError<SubtokenResponse>);
  }

  #getUrl(url: string) {
    return new URL(url, this.options?.url || 'https://gw2.me/');
  }

  #fetch(endpoint: string | URL, init?: Partial<FetchWithDPoPInit>): Promise<Response> {
    const url = endpoint instanceof URL ? endpoint : this.#getUrl(endpoint);
    const dpop = this.options?.dpop;

    return fetchWithDPoP(url, {
      cache: 'no-cache',
      method: 'GET',
      ...init,
      headers: { ...init?.headers, Authorization: `${dpop ? 'DPoP' : 'Bearer'} ${this.access_token}` },
    }, dpop, this.access_token);
  }
}

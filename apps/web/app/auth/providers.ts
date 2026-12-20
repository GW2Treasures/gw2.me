import { UserProviderRequest, UserProviderType } from '@gw2me/database';
import 'server-only';

import { discord } from './discord';
import { github } from './github';
import { steam } from './steam';
import { google } from './google';
import { epicgames } from './epicgames';

export interface ProviderConfig {
  id: UserProviderType,

  supportsPKCE: boolean,

  getAuthUrl(options: { redirect_uri: string, state: string, code_challenge?: string, code_challenge_method?: string, prompt?: boolean }): string,

  getUser(params: { searchParams: { code?: string } & Record<string, string | undefined>, authRequest: UserProviderRequest }): Promise<ProviderProfile>,
}

export interface ProviderProfile {
  /** identifier used by the provider */
  accountId: string,

  /** display name that is used on the provider side to identify the user */
  accountName: string,

  /** username that should be used on gw2.me  */
  username: string,

  /** email */
  email?: string,

  emailVerified?: boolean,

  /** token to make additional requests in the future */
  token: object,
}

type OAuth2ProviderType = Exclude<UserProviderType, 'passkey'>;

// map user provider keys to functions creating the provider configs
const providers = {
  [UserProviderType.discord]: discord,
  [UserProviderType.github]: github,
  [UserProviderType.steam]: steam,
  [UserProviderType.google]: google,
  [UserProviderType.epicgames]: epicgames,
} satisfies Record<OAuth2ProviderType, () => Promise<ProviderConfig | undefined>>;

/** Cache of the created provider configs, so each provider is only created (and logged as disabled) once */
const providerCache = new Map<OAuth2ProviderType, Promise<ProviderConfig | undefined>>();

function createProvider(type: OAuth2ProviderType): Promise<ProviderConfig | undefined> {
  let config = providerCache.get(type);

  if(!config) {
    config = providers[type]();
    providerCache.set(type, config);

    // don't cache failures, so the next call can try again
    config.catch(() => providerCache.delete(type));
  }

  return config;
}

/**
 * Returns the config of the provider `type`.
 * Returns `undefined` if `type` is not a provider or the provider is not configured.
 * The config is read from env variables, so this is only available at runtime.
 */
export function getProvider(type: string): Promise<ProviderConfig | undefined> {
  return Object.hasOwn(providers, type)
    ? createProvider(type as OAuth2ProviderType)
    : Promise.resolve(undefined);
}

/** Returns the configs of all providers, `undefined` for providers that are not configured */
export async function getProviders(): Promise<Record<OAuth2ProviderType, ProviderConfig | undefined>> {
  const types = Object.keys(providers) as OAuth2ProviderType[];
  const configs = await Promise.all(types.map(createProvider));

  return Object.fromEntries(types.map((type, i) => [type, configs[i]])) as Record<OAuth2ProviderType, ProviderConfig | undefined>;
}

export function getJsonIfOk(response: Response) {
  if(!response.ok) {
    throw new Error('Could not load json');
  }

  return response.json();
}

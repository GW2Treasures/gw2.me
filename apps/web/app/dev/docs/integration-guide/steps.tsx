import { Code } from '@/components/Layout/Code';
import { Highlight } from '@/components/Layout/Highlight';
import { Scope } from '@gw2me/client';
import { List } from '@gw2treasures/ui/components/Layout/List';
import { ExternalLink } from '@gw2treasures/ui/components/Link/ExternalLink';
import { Notice } from '@gw2treasures/ui/components/Notice/Notice';
import Link from 'next/link';
import type { ReactNode } from 'react';
import type { Condition, GuidePart, GuideStep } from './questions';

interface PartOptions {
  when?: Condition,
  listItems?: boolean,
  content: ReactNode,
  prompt: string,
  /** Code example, shown after the content and included in the prompt */
  code?: { language: string, source: string },
}

function part({ when, listItems, content, prompt, code }: PartOptions): GuidePart<ReactNode> {
  return {
    when,
    listItems,
    content: (
      <>
        {content}
        {code && <Code><Highlight language={code.language} code={code.source}/></Code>}
      </>
    ),
    prompt: code ? `${prompt}\n\n\`\`\`${code.language}\n${code.source}\n\`\`\`` : prompt,
  };
}

const usesApi = ['api', 'both'];
const withoutServer = ['client', 'native'];

/** Public apps that load data from the API use DPoP, because they only get a refresh token with it */
const usesDPoP: Condition = { platform: withoutServer, goal: usesApi };

/** Servers that only access the API and don't need to know the user, because the tokens are stored in the session */
const storesTokensInSession: Condition = { platform: ['server'], goal: ['api'], login: ['none'], background: ['no'] };

/** Servers that only access the API, but have to recognize the user to store the tokens for background jobs */
const storesTokensByUserId: Condition = { platform: ['server'], goal: ['api'], login: ['none'], background: ['yes'] };

const redirectUris = {
  server: 'https://example.com/auth/gw2me/callback',
  client: 'https://example.com/callback',
  native: 'http://127.0.0.1/callback',
};

/** Scopes requested by the examples, depending on the platform and goal */
const scopeVariants: { when: Condition, platforms: (keyof typeof redirectUris)[], scopes: Scope[] }[] = [
  { when: { goal: ['login'] }, platforms: ['server', 'client', 'native'], scopes: [Scope.Identify] },
  { when: { goal: ['both'] }, platforms: ['server', 'client', 'native'], scopes: [Scope.Identify, Scope.GW2_Account] },
  { when: { goal: ['api'] }, platforms: ['client', 'native'], scopes: [Scope.GW2_Account] },
  { when: storesTokensInSession, platforms: ['server'], scopes: [Scope.GW2_Account] },
  { when: { goal: ['api'], login: ['other'] }, platforms: ['server'], scopes: [Scope.GW2_Account] },
  // the user id is required to recognize the user
  { when: storesTokensByUserId, platforms: ['server'], scopes: [Scope.Identify, Scope.GW2_Account] },
];

const scopeNames = Object.fromEntries(Object.entries(Scope).map(([name, scope]) => [scope, name])) as Record<Scope, string>;

const sessionComment = {
  server: '// Store `code_verifier` in the session of the user with `state` as key,\n// because there might be multiple logins at the same time',
  client: 'sessionStorage.setItem(\'gw2me\', JSON.stringify({ state, code_verifier }));',
  native: '// Keep `state` and `code_verifier` in memory until the user returns',
};

const redirectCode = {
  server: '// Redirect the user to `url`',
  client: 'location.assign(url);',
  native: '// Open `url` in the default browser',
};

const dpopComment = {
  client: 'await saveKeyPair(state, keyPair); // your own function, has to use IndexedDB',
  native: '// Also keep `keyPair` in memory',
};

const generateKeyPair = {
  client: ['const keyPair = await generateDPoPKeyPair();'],
  native: [
    '// `generateDPoPKeyPair()` creates a key that can\'t be exported to the secure storage',
    'const keyPair = await crypto.subtle.generateKey({ name: \'ECDSA\', namedCurve: \'P-256\' }, true, [\'sign\']);',
  ],
};

const authorizeExamples = scopeVariants.flatMap(({ when, platforms, scopes }) => platforms.flatMap((platform) => {
  // see `usesDPoP`
  const dpopPlatform = platform !== 'server' && scopes.includes(Scope.GW2_Account) ? platform : undefined;

  return [
    part({
      when: { ...when, platform: [platform], library: ['gw2me'] },
      content: null,
      prompt: 'Example:',
      code: {
        language: 'ts',
        source: [
          ...(dpopPlatform ? [`import { ${dpopPlatform === 'client' ? 'generateDPoPKeyPair, ' : ''}jwkThumbprint } from '@gw2me/client/dpop';`] : []),
          'import { generatePKCEPair } from \'@gw2me/client/pkce\';',
          '',
          'const state = crypto.randomUUID();',
          'const { code_verifier, challenge } = await generatePKCEPair();',
          sessionComment[platform],
          ...(dpopPlatform ? ['', ...generateKeyPair[dpopPlatform], dpopComment[dpopPlatform]] : []),
          '',
          'const url = gw2me.getAuthorizationUrl({',
          platform === 'native' ? '  redirect_uri, // http://127.0.0.1:<port>/callback' : `  redirect_uri: '${redirectUris[platform]}',`,
          `  scopes: [${scopes.map((scope) => `Scope.${scopeNames[scope]}`).join(', ')}],`,
          '  include_granted_scopes: true,',
          '  state,',
          '  ...challenge,',
          ...(dpopPlatform ? ['  dpop_jkt: await jwkThumbprint(keyPair.publicKey),'] : []),
          '});',
          redirectCode[platform],
        ].join('\n'),
      },
    }),
    part({
      when: { ...when, platform: [platform], library: ['oauth'] },
      content: <p>Your library creates a URL with these parameters (formatted for readability):</p>,
      prompt: 'The library has to create a URL with these parameters (formatted for readability, values have to be URL-encoded):',
      code: {
        language: 'text',
        source: [
          'https://gw2.me/oauth2/authorize',
          '  ?response_type=code',
          '  &client_id=<client_id>',
          `  &redirect_uri=${platform === 'native' ? 'http://127.0.0.1:<port>/callback' : redirectUris[platform]}`,
          `  &scope=${scopes.join(' ')}`,
          '  &include_granted_scopes=true',
          '  &state=<random state>',
          '  &code_challenge=<code challenge>',
          '  &code_challenge_method=S256',
          ...(dpopPlatform ? ['  &dpop_jkt=<JWK thumbprint of the DPoP key> (only with DPoP)'] : []),
        ].join('\n'),
      },
    }),
  ];
}));

const loadRequest = {
  client: [
    'const searchParams = new URLSearchParams(location.search);',
    'const { state: storedState, code_verifier } = JSON.parse(sessionStorage.getItem(\'gw2me\') ?? \'{}\');',
    '',
    '// The code can only be used once, so make sure this doesn\'t run again',
    'sessionStorage.removeItem(\'gw2me\');',
    'history.replaceState(null, \'\', location.pathname);',
  ],
  native: ['// `storedState`, `code_verifier` and `redirect_uri` are the values from the authorization request'],
};

const callbackExamples = ([
  { platform: 'server' },
  { platform: 'client', goal: ['login'] },
  { platform: 'native', goal: ['login'] },
  { platform: 'client', goal: usesApi, dpop: 'const keyPair = await loadKeyPair(state); // your own function, from IndexedDB' },
  { platform: 'native', goal: usesApi, dpop: '// `keyPair` was generated for the authorization request' },
] satisfies { platform: keyof typeof redirectUris, goal?: string[], dpop?: string }[]).map(({ platform, goal, dpop }: { platform: keyof typeof redirectUris, goal?: string[], dpop?: string }) => part({
  when: { platform: [platform], ...(goal && { goal }), library: ['gw2me'] },
  content: null,
  prompt: 'Example (`parseAuthorizationResponseSearchParams` checks `iss` and throws if there is an `error`, but does not check `state`):',
  code: {
    language: 'ts',
    source: [
      ...(dpop ? ['import type { DPoPCallback } from \'@gw2me/client\';', 'import { createDPoPJwt } from \'@gw2me/client/dpop\';', ''] : []),
      ...(platform === 'server' ? [] : [...loadRequest[platform], '']),
      '// Checks `iss` and throws a `Gw2MeOAuthError` if gw2.me returned an error (for example because the user canceled)',
      'const { code, state } = gw2me.parseAuthorizationResponseSearchParams(searchParams);',
      '',
      ...(platform === 'server' ? [
        '// Load the `code_verifier` stored for this `state` from the session, then delete it',
        'if(!state || !code_verifier) {',
      ] : [
        'if(!state || state !== storedState) {',
      ]),
      '  throw new Error(\'Invalid state\');',
      '}',
      '',
      ...(dpop ? [dpop, 'const dpop: DPoPCallback = (params) => createDPoPJwt(params, keyPair);', ''] : []),
      'const token = await gw2me.getAccessToken({',
      '  code,',
      '  code_verifier,',
      platform === 'native' ? '  redirect_uri,' : `  redirect_uri: '${redirectUris[platform]}',`,
      ...(dpop ? ['  dpop,'] : []),
      '});',
    ].join('\n'),
  },
}));

/** How to authorize requests to the gw2.me API with the access token, only used in prompts */
const authorizationHeader = [
  { when: { platform: ['server'] }, prompt: 'Send the header `Authorization: Bearer <access_token>` with this request.' },
  { when: { platform: withoutServer, goal: ['login'] }, prompt: 'Send the header `Authorization: Bearer <access_token>` with this request.' },
  { when: usesDPoP, prompt: 'If the `token_type` is `DPoP`, send the header `Authorization: DPoP <access_token>` and a `DPoP` header with a new proof (including the `ath` claim). If the error is `use_dpop_nonce`, repeat the request with the `nonce` from the `DPoP-Nonce` header. Without DPoP, send `Authorization: Bearer <access_token>`.' },
] satisfies { when: Condition, prompt: string }[];

const authorizationHeaderParts = authorizationHeader.map(({ when, prompt }) => part({
  when: { ...when, library: ['oauth'] },
  content: null,
  prompt,
}));

const loadUserHints = [
  part({
    when: { platform: ['server'], library: ['gw2me'] },
    content: null,
    prompt: 'In `@gw2me/client`, this is `gw2me.api(access_token).user()`.',
  }),
  part({
    when: { platform: withoutServer, goal: ['login'], library: ['gw2me'] },
    content: null,
    prompt: 'In `@gw2me/client`, this is `gw2me.api(access_token).user()`.',
  }),
  part({
    when: { ...usesDPoP, library: ['gw2me'] },
    content: null,
    prompt: 'In `@gw2me/client`, this is `gw2me.api(access_token, { dpop }).user()`, using the same `dpop` callback as for the token request.',
  }),
];

const apiExamples = Object.entries({ server: false, client: true, native: true }).map(([platform, dpop]) => part({
  when: { platform: [platform], library: ['gw2me'] },
  content: null,
  prompt: 'Example:',
  code: {
    language: 'ts',
    source: [
      dpop ? '// `dpop` is the same callback as for the token request' : undefined,
      `const api = gw2me.api(access_token${dpop ? ', { dpop }' : ''});`,
      '',
      'const { accounts } = await api.accounts();',
      'const { subtoken, expiresAt } = await api.subtoken(accounts[0].id);',
      '',
      ...(platform === 'client' ? [
        'const response = await fetch(`https://api.guildwars2.com/v2/account?access_token=${subtoken}`);',
      ] : [
        'const response = await fetch(\'https://api.guildwars2.com/v2/account\', {',
        '  headers: { Authorization: `Bearer ${subtoken}` },',
        '});',
      ]),
    ].filter((line) => line !== undefined).join('\n'),
  },
}));

const revokeHint = '(`POST https://gw2.me/api/token/revoke` with `token`, or `gw2me.revokeToken({ token })` in `@gw2me/client`)';

export const steps: GuideStep<ReactNode>[] = [
  {
    id: 'register',
    title: 'Register your app',
    parts: [
      part({
        when: { platform: ['server'] },
        content: (
          <p>
            <Link href="/dev/applications/create">Create an application</Link> with the type <b>Confidential</b>, generate a client secret and
            add the redirect URI of your app, for example <Code inline>{redirectUris.server}</Code>. Add a second redirect URI for local development.
          </p>
        ),
        prompt: `The developer has to do this at https://gw2.me/dev/applications/create. Tell them to select the type "Confidential", generate a client secret and add the exact redirect URIs you are going to implement (for example \`${redirectUris.server}\` and one for local development).`,
      }),
      part({
        when: { platform: ['client'] },
        content: (
          <p>
            <Link href="/dev/applications/create">Create an application</Link> with the type <b>Public</b>, because code in the browser can&apos;t keep a secret.
            Add the redirect URI of your app, for example <Code inline>{redirectUris.client}</Code>. Add a second redirect URI for local development.
          </p>
        ),
        prompt: `The developer has to do this at https://gw2.me/dev/applications/create. Tell them to select the type "Public" and add the exact redirect URIs you are going to implement (for example \`${redirectUris.client}\` and one for local development). There is no client secret, because code in the browser can't keep one.`,
      }),
      part({
        when: { platform: ['native'] },
        content: (
          <p>
            <Link href="/dev/applications/create">Create an application</Link> with the type <b>Public</b>, because an installed app can&apos;t keep a secret.
            Add the redirect URI your app uses to <Link href="#authorize">receive the response</Link>, for example <Code inline>{redirectUris.native}</Code> (without a port) or <Code inline>com.example.app:/callback</Code>.
          </p>
        ),
        prompt: `The developer has to do this at https://gw2.me/dev/applications/create. Tell them to select the type "Public" and add the redirect URI you are going to implement (see the options in the step "Send users to gw2.me"). Register loopback URIs without a port, for example \`${redirectUris.native}\`. There is no client secret, because an installed app can't keep one.`,
      }),
      part({
        content: <p>See <Link href="/dev/docs/manage-apps">Manage Applications</Link> for all settings.</p>,
        prompt: 'Redirect URIs have to match exactly, including the path. Only the port of `127.0.0.1` and `[::1]` can vary. They have to use https, except for loopback IPs, `localhost`, `*.localhost` and private-use schemes of installed apps (for example `com.example.app:/callback`).',
      }),
    ],
  },

  {
    id: 'setup',
    title: 'Set up the client',
    parts: [
      part({
        when: { platform: ['server'] },
        content: <p>Add the client ID and client secret to the configuration of your server. The secret must never be sent to the browser or committed to your repository.</p>,
        prompt: 'Read the client ID and client secret from the server configuration (for example environment variables). The secret must never reach the browser or the repository.',
      }),
      part({
        when: { platform: withoutServer },
        content: <p>Add the client ID to your app. It is public and can be part of your source code.</p>,
        prompt: 'Add the client ID to the app configuration. It is public and can be part of the source code.',
      }),
      part({
        when: { platform: ['server', 'native'], library: ['gw2me'] },
        content: <p>Install the <Link href="/dev/docs/libraries">client library</Link> <Code inline>@gw2me/client</Code> and create a client.</p>,
        prompt: 'Install the npm package `@gw2me/client`. Its TypeScript types document all parameters. If it is already installed, update it to the latest version.',
      }),
      part({
        when: { platform: ['client'], library: ['gw2me'] },
        content: (
          <p>
            Install the <Link href="/dev/docs/libraries">client library</Link> <Code inline>@gw2me/client</Code> and create a client.
            If your app has no build step, you can <ExternalLink href="https://github.com/GW2Treasures/gw2.me/blob/main/packages/client/README.md#without-a-build-step">load it from a CDN</ExternalLink> instead.
          </p>
        ),
        prompt: [
          'If the browser code goes through a bundler, install the npm package `@gw2me/client`, or update it to the latest version. Its TypeScript types document all parameters.',
          '',
          'If there is no bundler, don\'t add one. Load the ES modules from jsDelivr with an import map, as described in the section "Without a build step" of https://raw.githubusercontent.com/GW2Treasures/gw2.me/main/packages/client/README.md. Use the exact latest version. Look up the integrity hashes, never make them up. If the browser blocks a file, look up its hash again instead of removing the hash. If the project avoids third-party scripts, copy all `.js` files from `dist` of the npm package into the project instead. All parameters are documented in the `.d.ts` files in `dist`. The examples in this guide are TypeScript, so remove the types in plain JavaScript. In classic scripts, load the modules with `import()` inside an async function.',
        ].join('\n'),
      }),
      part({
        when: { platform: ['server'], library: ['gw2me'] },
        content: null,
        prompt: 'Example:',
        code: {
          language: 'ts',
          source: [
            'import { Gw2MeClient, Scope } from \'@gw2me/client\';',
            '',
            'const gw2me = new Gw2MeClient({',
            '  client_id: process.env.GW2ME_CLIENT_ID!,',
            '  client_secret: process.env.GW2ME_CLIENT_SECRET!,',
            '});',
          ].join('\n'),
        },
      }),
      part({
        when: { platform: withoutServer, library: ['gw2me'] },
        content: null,
        prompt: 'Example:',
        code: {
          language: 'ts',
          source: [
            'import { Gw2MeClient, Scope } from \'@gw2me/client\';',
            '',
            'const gw2me = new Gw2MeClient({ client_id: \'<client_id>\' });',
          ].join('\n'),
        },
      }),
      part({
        when: { library: ['oauth'] },
        content: (
          <p>
            Use an OAuth 2.0 library for your language or framework instead of writing the flow yourself. Check the list of <Link href="/dev/docs/libraries#tested-libraries">tested libraries</Link>.
            Most libraries need the <Link href="/dev/docs#urls">authorization and token URL</Link>, some can load everything from the Authorization Server Metadata.
          </p>
        ),
        prompt: [
          'Use the OAuth 2.0 support of the framework or an established OAuth 2.0 library, don\'t write the flow yourself. Libraries tested with gw2.me are listed at https://gw2.me/dev/docs/libraries.md#tested-libraries. Configure it with:',
          '',
          '- Authorization URL: `https://gw2.me/oauth2/authorize`',
          '- Token URL: `https://gw2.me/api/token` (supports `client_secret_basic` and `client_secret_post`)',
          '- Revocation URL: `https://gw2.me/api/token/revoke`',
          '- Issuer: `https://gw2.me`',
          '- PKCE: `S256`',
          '',
          'gw2.me is an OAuth 2.0 provider and does not issue ID tokens. If the library expects OpenID Connect, configure it as a generic OAuth 2.0 provider.',
        ].join('\n'),
      }),
      part({
        when: { platform: ['client'], goal: ['login'] },
        content: <p>If your app has a Content Security Policy, it has to allow <Code inline>https://gw2.me</Code> in <Code inline>connect-src</Code> (or <Code inline>default-src</Code>).</p>,
        prompt: 'If the app has a Content Security Policy, it has to allow `https://gw2.me` in `connect-src` (or `default-src`).',
      }),
      part({
        when: { platform: ['client'], goal: usesApi },
        content: <p>If your app has a Content Security Policy, it has to allow <Code inline>https://gw2.me</Code> and <Code inline>https://api.guildwars2.com</Code> in <Code inline>connect-src</Code> (or <Code inline>default-src</Code>).</p>,
        prompt: 'If the app has a Content Security Policy, it has to allow `https://gw2.me` and `https://api.guildwars2.com` in `connect-src` (or `default-src`).',
      }),
      part({
        when: { platform: ['client'], library: ['gw2me'] },
        content: <p>If you load the client library from jsDelivr, the policy also has to allow <Code inline>{'https://cdn.jsdelivr.net/npm/@gw2me/client@<version>/'}</Code> and the inline import map in <Code inline>script-src</Code>.</p>,
        prompt: 'If you load `@gw2me/client` from jsDelivr, the policy also has to allow `https://cdn.jsdelivr.net/npm/@gw2me/client@<version>/` and the inline import map in `script-src`.',
      }),
    ],
  },

  {
    id: 'storage',
    title: 'Prepare your storage',
    when: { platform: ['server'] },
    parts: [
      part({
        when: { login: ['other'], goal: ['login', 'both'] },
        content: (
          <p>
            Add a table for gw2.me connections with the ID of your user and the gw2.me user ID. Both have to be unique.
            Your user table and other logins don&apos;t need to change.
          </p>
        ),
        prompt: 'Add a table (or the equivalent for the storage in use) for gw2.me connections with the ID of the app\'s user and the gw2.me user ID, both unique. If the app already has a table for social logins, use that. Don\'t change existing users or other logins. If the app doesn\'t have the other login yet, ask the developer how it should work before adding it.',
      }),
      part({
        when: { login: ['other'], goal: ['api'] },
        content: (
          <p>
            Add a table for gw2.me connections with the ID of your user, which has to be unique.
            Your user table and logins don&apos;t need to change.
          </p>
        ),
        prompt: 'Add a table (or the equivalent for the storage in use) for gw2.me connections with the ID of the app\'s user (unique). Don\'t change existing users or logins. If the app doesn\'t have a login yet, ask the developer how it should work before adding it. The gw2.me user ID is not needed, because gw2.me is not used as a login.',
      }),
      part({
        when: { login: ['none'], goal: ['login', 'both'] },
        content: <p>Store users by their gw2.me user ID. Don&apos;t use the name or email to identify users, because both can change.</p>,
        prompt: 'Store users by their gw2.me user ID (unique). Don\'t identify users by name or email, because both can change.',
      }),
      part({
        when: storesTokensByUserId,
        content: <p>Store connections by the gw2.me user ID, so your app recognizes users who connect again and doesn&apos;t load their data twice.</p>,
        prompt: 'Store connections by the gw2.me user ID (unique), so the app recognizes users who connect again (for example on a different device) and doesn\'t run background jobs twice. Don\'t identify users by name or email, because both can change.',
      }),
      part({
        when: { goal: ['both'] },
        content: <p>Also store one set of tokens for each user: the access token, its expiration, the refresh token and the granted scopes. Encrypt the tokens if you can. If you need more scopes later, compare them with the granted scopes and ask the user to connect again.</p>,
        prompt: 'Also store one set of tokens for each user: the access token, its expiration, the refresh token and the granted scopes, encrypted if the app has a way to do that. If the app needs more scopes later, compare them with the granted scopes and ask the user to connect again.',
      }),
      part({
        when: { goal: ['api'], login: ['other'] },
        content: <p>Also store the access token, its expiration, the refresh token and the granted scopes in this table. Encrypt the tokens if you can. If you need more scopes later, compare them with the granted scopes and ask the user to connect again.</p>,
        prompt: 'Also store the access token, its expiration, the refresh token and the granted scopes in this table, encrypted if the app has a way to do that. If the app needs more scopes later, compare them with the granted scopes and ask the user to connect again.',
      }),
      part({
        when: storesTokensByUserId,
        content: <p>Also store the access token, its expiration, the refresh token and the granted scopes. Encrypt the tokens if you can. If you need more scopes later, compare them with the granted scopes and ask the user to connect again.</p>,
        prompt: 'Also store the access token, its expiration, the refresh token and the granted scopes, encrypted if the app has a way to do that. If the app needs more scopes later, compare them with the granted scopes and ask the user to connect again.',
      }),
      part({
        when: storesTokensInSession,
        content: (
          <p>
            Store the access token, its expiration and the refresh token in the session on your server. You don&apos;t need a user table:
            every session gets its own tokens from gw2.me, so users can connect in multiple browsers at the same time.
          </p>
        ),
        prompt: 'Store the access token, its expiration and the refresh token in the server-side session. If the app only has cookie sessions, the cookie has to be encrypted and `httpOnly`. Don\'t add a user table: every authorization creates independent tokens, so each session can have its own.',
      }),
      part({
        when: { goal: ['login'] },
        content: <p>You don&apos;t need to store any gw2.me tokens, because you only use them once during the login.</p>,
        prompt: 'Don\'t store gw2.me tokens. They are only used once during the login.',
      }),
    ],
  },

  {
    id: 'authorize',
    title: 'Send users to gw2.me',
    parts: [
      part({
        when: { goal: ['login', 'both'] },
        content: <p>Add a <b>Login with gw2.me</b> button that follows the <Link href="/dev/docs/branding">branding guidelines</Link>.</p>,
        prompt: 'Add a "Login with gw2.me" button that follows https://gw2.me/dev/docs/branding.md. The service is always called "gw2.me" (lowercase).',
      }),
      part({
        when: { goal: ['api'] },
        content: <p>Add a <b>Connect with gw2.me</b> button that follows the <Link href="/dev/docs/branding">branding guidelines</Link>.</p>,
        prompt: 'Add a "Connect with gw2.me" button that follows https://gw2.me/dev/docs/branding.md. The service is always called "gw2.me" (lowercase).',
      }),
      part({
        when: { login: ['other'], goal: ['login', 'both'] },
        content: <p>Show it next to your other login options. Also add a <b>Connect with gw2.me</b> button to the account settings for users who are already logged in.</p>,
        prompt: 'Show it next to the other login options. Also add a "Connect with gw2.me" button to the account settings for users who are already logged in.',
      }),
      part({
        when: { login: ['other'], goal: ['both'] },
        content: <p>Users who log in another way don&apos;t have a gw2.me connection yet. Show them the <b>Connect with gw2.me</b> button wherever your app needs account data.</p>,
        prompt: 'Users who log in another way don\'t have a gw2.me connection (and no tokens) yet. Handle this case everywhere the app needs account data and show them the "Connect with gw2.me" button there.',
      }),
      part({
        when: { login: ['other'], goal: ['api'] },
        content: <p>Only show it to users who are logged in to your app, for example in the account settings.</p>,
        prompt: 'Only show it to users who are logged in to the app, for example in the account settings. gw2.me is not used as a login.',
      }),
      part({
        content: (
          <p>
            The button starts the authorization flow. Generate a new <Code inline>state</Code> and <Link href="/dev/docs/access-tokens#pkce">PKCE</Link> pair each time, and
            only request the <Link href="/dev/docs/scopes">scopes</Link> you need. With <Code inline>include_granted_scopes</Code>, a later login doesn&apos;t remove scopes the user already granted.
          </p>
        ),
        prompt: 'The button starts the OAuth 2.0 authorization code flow. Generate a new random `state` and PKCE pair for each request. Don\'t set `prompt=consent` for the normal flow. `include_granted_scopes` makes sure that a later login doesn\'t remove scopes the user already granted.',
      }),
      part({
        when: { goal: usesApi },
        content: (
          <p>
            Scopes for the Guild Wars 2 API have the same names as API key permissions with the prefix <Code inline>gw2:</Code>.
            Add the ones your app needs to the example, such as <Code inline>gw2:inventories</Code>.
          </p>
        ),
        prompt: 'Scopes for the Guild Wars 2 API have the same names as API key permissions with the prefix `gw2:` (for example `gw2:inventories`). Check which Guild Wars 2 API endpoints the app uses and only request the scopes these need. The example only includes `gw2:account`.',
      }),
      part({
        when: { platform: ['native'] },
        content: (
          <>
            <p>Choose how your app receives the response from the browser, as described in <ExternalLink href="https://datatracker.ietf.org/doc/html/rfc8252#section-7">RFC 8252 - OAuth 2.0 for Native Apps</ExternalLink>:</p>
            <List>
              <li>
                <b>Local server</b> (Windows, Linux and macOS): start a temporary HTTP server on <Code inline>127.0.0.1</Code> with a free port before you open the browser,
                and use <Code inline>http://127.0.0.1:&lt;port&gt;/callback</Code> as redirect URI. The port doesn&apos;t have to be registered. Only listen on the loopback interface and don&apos;t use <Code inline>localhost</Code>.
              </li>
              <li>
                <b>Custom protocol</b> (mobile and macOS): register a private-use scheme with the operating system, which then opens your app with the response.
                Use a domain you control in reverse order as scheme, for example <Code inline>com.example.app:/callback</Code>. Short names like <Code inline>myapp:</Code> are not allowed.
              </li>
              <li>
                <b>Claimed https URL</b> (iOS and Android): Universal Links or App Links open your app for a URL on your own domain.
                Prefer this if you can, because other apps can&apos;t claim the same URL.
              </li>
            </List>
            <p>Open the authorization URL in the default browser or an in-app browser tab of the operating system (such as Android Custom Tabs). Don&apos;t use an embedded web view.</p>
          </>
        ),
        prompt: [
          'Choose how the app receives the response from the browser, following RFC 8252 (OAuth 2.0 for Native Apps, https://datatracker.ietf.org/doc/html/rfc8252#section-7). If the app already handles one of these, use that:',
          '',
          '- Local server (Windows, Linux and macOS): start a temporary HTTP server on a free port before opening the browser and use `http://127.0.0.1:<port>/callback` as redirect URI. The port doesn\'t have to be registered. Only listen on the loopback interface, never on all interfaces, and don\'t use `localhost`. If IPv4 may be unavailable, also support `http://[::1]:<port>/callback`, which has to be registered separately.',
          '- Custom protocol (mobile and macOS): register a private-use scheme with the operating system, which then opens the app with the response. The scheme has to be a domain the developer controls in reverse order, for example `com.example.app:/callback` (with a single slash). Short names like `myapp:` are not allowed. Handle the case that the app is already running.',
          '- Claimed https URL (iOS Universal Links, Android App Links): the operating system opens the app for a URL on the developer\'s own domain. Prefer this where possible, because other apps can\'t claim the same URL.',
          '',
          'Open the authorization URL in the default browser or an in-app browser tab of the operating system (for example Android Custom Tabs or `ASWebAuthenticationSession`), never in an embedded web view. The examples use the local server.',
        ].join('\n'),
      }),
      part({
        when: usesDPoP,
        content: (
          <p>
            Also generate a new <Link href="/dev/docs/access-tokens#dpop">DPoP</Link> key pair each time. gw2.me binds the tokens to this key, so they can&apos;t be used without it.
            Public apps only get a refresh token if they use DPoP.
          </p>
        ),
        prompt: 'Use DPoP (RFC 9449): generate a new ES256 key pair for each authorization request. gw2.me binds the tokens to this key. Public apps only get a refresh token if they use DPoP. See https://gw2.me/dev/docs/access-tokens.md#dpop.',
      }),
      part({
        when: { ...usesDPoP, platform: ['client'] },
        content: <p>Store the key pair in IndexedDB while the user is on gw2.me. It can&apos;t be exported, so it can&apos;t be stored in <Code inline>sessionStorage</Code>.</p>,
        prompt: 'Create the private key as non-extractable `CryptoKey` and store the key pair object directly in IndexedDB while the user is on gw2.me. It can\'t be serialized to JSON, so `sessionStorage` and `localStorage` don\'t work. Remove key pairs of canceled or failed requests.',
      }),
      part({
        when: { ...usesDPoP, library: ['oauth'] },
        content: (
          <p>
            Not every OAuth 2.0 library supports DPoP.
            gw2.me also works without DPoP, but then there is no refresh token and your app has to start the authorization flow again when the access token expires.
            Users who already authorized your app are usually redirected back immediately.
          </p>
        ),
        prompt: 'Not every OAuth 2.0 library supports DPoP, so check this before choosing one. If there is no suitable library with DPoP support, don\'t implement DPoP yourself. Leave it out and tell the developer: there is no refresh token then, so the app has to start the authorization flow again when the access token expires. Users who already authorized the app are usually redirected back immediately, without seeing the consent screen.',
      }),
      ...authorizeExamples,
    ],
  },

  {
    id: 'callback',
    title: 'Handle the callback',
    parts: [
      part({
        content: (
          <>
            <p>gw2.me redirects the user back to your redirect URI. Handle the request in this order:</p>
            <List numbered>
              <li>Check that <Code inline>state</Code> matches the stored value and <Code inline>iss</Code> is <Code inline>https://gw2.me</Code>. Delete the stored <Code inline>state</Code>, so it can only be used once.</li>
              <li>If there is an <Code inline>error</Code>, show a message and let the user try again. Users can cancel the authorization.</li>
              <li><Link href="/dev/docs/access-tokens#access-token">Exchange the <Code inline>code</Code></Link> for an access token.</li>
            </List>
          </>
        ),
        prompt: [
          'gw2.me redirects back to the redirect URI. In this order:',
          '',
          '1. Check that `state` matches the stored value (use it only once) and that `iss` is exactly `https://gw2.me`.',
          '2. If there is an `error` parameter, show a message and let the user try again. `access_denied` means the user canceled.',
          '3. Exchange the `code` for an access token using the same `redirect_uri` and the stored `code_verifier`.',
        ].join('\n'),
      }),
      part({
        when: { platform: ['client'] },
        content: (
          <p>
            Make sure this only runs once, even if the user reloads the page. If the <Code inline>code</Code> is used again, gw2.me revokes the tokens you already got.
            Delete the stored <Code inline>state</Code> and remove the parameters from the URL before the token request.
          </p>
        ),
        prompt: 'The `code` can only be used once. If it is used again, gw2.me also revokes the tokens it already issued for it. Read and delete the stored `state` and `code_verifier` and remove the query parameters with `history.replaceState` before the token request. Make sure the callback can\'t run twice, for example because of a reload or effects that run twice in React StrictMode.',
      }),
      part({
        when: { platform: ['native'] },
        content: <p>If you use a local server, show a page telling the user to return to your app and stop the server after the response. Also stop it if the user doesn&apos;t finish in time.</p>,
        prompt: 'If the app uses a local server, only accept requests to the callback path, respond with a page telling the user to return to the app, and stop the server after the response. Also stop it after a timeout or if the user cancels in the app. For all options, ignore responses received on a different redirect URI than the one used in the request.',
      }),
      part({
        when: usesDPoP,
        content: <p>Use the DPoP key pair from the authorization request for the token request. The response then includes a refresh token and the <Code inline>token_type</Code> is <Code inline>DPoP</Code>.</p>,
        prompt: 'With DPoP, the token request needs a `DPoP` header with a proof signed by the key pair from the authorization request. The response then includes a `refresh_token` and the `token_type` is `DPoP`.',
      }),
      ...callbackExamples,
      part({
        when: { library: ['oauth'] },
        content: <p>Your library should handle most of this. Make sure that it checks <Code inline>state</Code> and sends the PKCE <Code inline>code_verifier</Code>.</p>,
        prompt: 'The library should handle most of this. Verify that it checks `state` and sends the PKCE `code_verifier`. Check `iss` yourself if the library doesn\'t.',
      }),
    ],
  },

  {
    id: 'user',
    title: 'Log in the user',
    when: { goal: ['login', 'both'] },
    parts: [
      part({
        content: (
          <p>
            Load the user from <Code inline>https://gw2.me/api/user</Code> (<Code inline>api.user()</Code> in the client library).
            Use <Code inline>sub</Code>, the gw2.me user ID, to identify the user. See <Link href="/dev/docs/users">Users</Link>.
          </p>
        ),
        prompt: 'Load the user with `GET https://gw2.me/api/user`. The response is `{ "sub": "...", "user": { "id": "...", "name": "..." } }`. Use `sub`, the gw2.me user ID, to identify the user (`user.id` is always the same value).',
      }),
      ...authorizationHeaderParts,
      ...loadUserHints,
      part({
        when: { platform: ['server'], login: ['none'] },
        content: <p>Create the user if the ID is new, otherwise update the name. Then start a session with a new session ID.</p>,
        prompt: 'Create the user if the ID is new, otherwise update the name. Then start a session with a new session ID, using the session handling of the framework.',
      }),
      part({
        when: { login: ['other'] },
        content: (
          <>
            <p>What happens next depends on the user:</p>
            <List>
              <li><b>Already logged in to your app:</b> connect the gw2.me user to the current account. Show an error if it is connected to a different account.</li>
              <li><b>Logged out, gw2.me user is connected:</b> log in to the connected account.</li>
              <li><b>Logged out, gw2.me user is unknown:</b> let the user choose between creating a new account and logging in with their other login to connect it.</li>
            </List>
            <p>Until the user has decided, keep the gw2.me user ID in the session on your server, never in the URL or a form field. Otherwise users could connect a gw2.me user that isn&apos;t theirs.</p>
            <Notice type="warning">Never connect accounts only because the name or email matches. This could give someone access to the account of another user.</Notice>
          </>
        ),
        prompt: [
          'What happens next depends on the user:',
          '',
          '- Already logged in to the app: connect the gw2.me user to the current account. Show an error if it is already connected to a different account.',
          '- Logged out and the gw2.me user is connected: log in to the connected account, with a new session ID.',
          '- Logged out and the gw2.me user is unknown: let the user choose between creating a new account and logging in with their other login to connect it.',
          '',
          'Until the user has decided, keep the gw2.me user ID (and the tokens, if they are needed later) in the server-side session for a few minutes. Never put them in a URL, form field or client-side storage, because users could change the ID. If the current account is already connected to another gw2.me user, ask the user to disconnect it first.',
          '',
          'Never connect accounts only because the name or email matches, this could give someone access to the account of another user. Users must not be able to disconnect gw2.me if it is their only login.',
        ].join('\n'),
      }),
      part({
        when: { platform: ['server'], goal: ['both'] },
        content: (
          <p>
            Save the tokens for this user. Every login creates new tokens and the previous ones stay valid,
            so <Link href="/dev/docs/refresh-tokens#revoke">revoke</Link> the refresh token you replace.
          </p>
        ),
        prompt: `Save the tokens for this user, only after the checks above. The browser must never get them. Every login creates new tokens and the previous ones stay valid. After saving the new tokens, revoke the refresh token that was replaced ${revokeHint}, which also revokes its access tokens.`,
      }),
      part({
        when: { platform: ['server'], goal: ['login'] },
        content: <p>After loading the user you don&apos;t need the tokens anymore, so <Link href="/dev/docs/refresh-tokens#revoke">revoke</Link> the refresh token.</p>,
        prompt: `After loading the user the tokens are not needed anymore. Revoke the refresh token ${revokeHint}, which also revokes the access token. The login should still succeed if this fails.`,
      }),
      part({
        when: { platform: withoutServer },
        content: (
          <p>
            Your app has no server, so the login only personalizes the app on this device.
            You can use <Link href="/dev/docs/users#settings">user settings</Link> to sync small amounts of data between devices.
          </p>
        ),
        prompt: 'The app has no server, so this login only personalizes the app on the device and can\'t protect data. Small amounts of non-critical data (a JSON object below 10kb) can be synced between devices with user settings, see https://gw2.me/dev/docs/users.md#settings. Only add this if the app needs it.',
      }),
      part({
        when: { platform: withoutServer, goal: ['login'] },
        content: (
          <p>
            Store the user ID and name on the device to keep the user logged in, and delete them when the user logs out.
            If you don&apos;t use the user settings, <Link href="/dev/docs/refresh-tokens#revoke">revoke</Link> the access token after loading the user.
          </p>
        ),
        prompt: `Store the user ID and name on the device to keep the user logged in, and delete them when the user logs out. If the app doesn't use the user settings, revoke the access token after loading the user ${revokeHint}. Public apps have to send their \`client_id\` for this. If the app uses the user settings, keep the access token and revoke it when the user logs out. There is no refresh token, so start the authorization flow again when the access token has expired.`,
      }),
    ],
  },

  {
    id: 'connect',
    title: 'Save the connection',
    when: { platform: ['server'], goal: ['api'] },
    parts: [
      part({
        when: { login: ['other'] },
        content: <p>Save the tokens for the user who is logged in to your app.</p>,
        prompt: 'Save the tokens for the user who is logged in to the app. Require a logged in user in the callback. The browser must never get the tokens.',
      }),
      part({
        when: storesTokensInSession,
        content: <p>Save the tokens in the session on your server, so the browser never gets them.</p>,
        prompt: 'Save the tokens in the session and create a new session ID. The browser must never get the tokens.',
      }),
      part({
        when: storesTokensByUserId,
        content: (
          <p>
            Load the <Link href="/dev/docs/users">user</Link> from <Code inline>https://gw2.me/api/user</Code> to get the gw2.me user ID.
            Save the tokens for this ID and only keep the ID in the session, so the browser never gets the tokens.
          </p>
        ),
        prompt: 'Load the user with `GET https://gw2.me/api/user` and the header `Authorization: Bearer <access_token>` (`gw2me.api(access_token).user()` in `@gw2me/client`) to get the gw2.me user ID from `sub`. Save the tokens for this ID, create a new session ID and only keep a reference to the user in the session. The browser must never get the tokens.',
      }),
      part({
        content: (
          <p>
            If there are already tokens from an earlier connection, replace them and <Link href="/dev/docs/refresh-tokens#revoke">revoke</Link> the old refresh token.
            gw2.me creates new tokens each time and the previous ones stay valid.
          </p>
        ),
        prompt: `If there are already tokens from an earlier connection, replace them. gw2.me creates new tokens each time and the previous ones stay valid, so revoke the old refresh token after saving the new tokens ${revokeHint}. This also revokes its access tokens. The user could have connected a different gw2.me user or selected different accounts, so load the accounts again.`,
      }),
    ],
  },

  {
    id: 'api-access',
    title: 'Access the Guild Wars 2 API',
    when: { goal: usesApi },
    parts: [
      part({
        content: (
          <>
            <List numbered>
              <li><Link href="/dev/docs/gw2-api#accounts">Get the accounts</Link> the user selected. There can be more than one, so show all of them at once or let the user switch between them.</li>
              <li><Link href="/dev/docs/gw2-api#subtoken">Request a subtoken</Link> for each account you need.</li>
              <li>Use the subtoken like an API key for requests to the Guild Wars 2 API.</li>
            </List>
            <p>
              Reuse the subtoken until shortly before <Code inline>expiresAt</Code>, then request a new one.
              If the request fails with <Code inline>not_found</Code>, the API keys the user added to gw2.me are probably missing permissions. Tell the user which permissions your app needs.
            </p>
            <p>
              Accounts with <Code inline>shared: true</Code> belong to someone else.
              If your app needs proof that an account belongs to the user, request the scope <Code inline>accounts.verified</Code> and check that <Code inline>verified</Code> is <Code inline>true</Code>.
            </p>
          </>
        ),
        prompt: [
          '1. Get the accounts the user selected with `GET https://gw2.me/api/accounts`. The response is `{ "accounts": [{ "id": "...", "name": "Example.1234", "shared": false }] }`. There can be more than one. Show all of them at once or let the user switch between them, whichever fits the app better.',
          '2. Request a subtoken for each account you need with `GET https://gw2.me/api/accounts/<accountId>/subtoken`. The response is `{ "subtoken": "...", "expiresAt": "<ISO 8601>" }`. The optional query parameter `permissions` (comma-separated, without the `gw2:` prefix) limits the permissions.',
          '3. Use the subtoken like an API key for requests to `https://api.guildwars2.com`.',
          '',
          'Cache the subtoken until shortly before `expiresAt`, don\'t request one for every API call. The error `not_found` (404) can mean that none of the user\'s API keys for this account has all requested permissions, so tell the user which permissions the app needs and that they have to add an API key with these permissions on gw2.me. The response doesn\'t include which permissions are missing.',
          '',
          'Accounts with `shared: true` belong to someone else. `shared: false` is no proof of ownership either, because users can add any API key they have. If the app needs proof, request the scope `accounts.verified` and check that `verified` is `true`.',
        ].join('\n'),
      }),
      ...authorizationHeader.map(({ when, prompt }) => part({
        when: { ...when, library: ['oauth'] },
        content: null,
        prompt: prompt.replace('with this request', 'with both gw2.me requests'),
      })),
      part({
        when: { platform: ['client'] },
        content: (
          <p>
            Browsers can&apos;t send the <Code inline>Authorization</Code> header to the Guild Wars 2 API, because it doesn&apos;t support CORS preflight requests.
            Use the query parameter <Code inline>access_token</Code> for the subtoken instead.
          </p>
        ),
        prompt: 'Browsers can\'t send the `Authorization` header (or other custom headers) to `https://api.guildwars2.com`, because it doesn\'t support CORS preflight requests. Use the query parameter `access_token` for the subtoken instead. This is the only exception to the rule about tokens in URLs. It does not apply to requests to gw2.me.',
      }),
      part({
        when: { library: ['oauth'] },
        content: (
          <p>
            In JavaScript or TypeScript, you can use the <Link href="/dev/docs/libraries">client library</Link> <Code inline>@gw2me/client</Code> only for these requests,
            with the access token from your OAuth library: <Code inline>new Gw2MeApi(access_token)</Code>.
          </p>
        ),
        prompt: 'If the app uses JavaScript or TypeScript, you can use the npm package `@gw2me/client` only for the gw2.me requests, with the access token from the OAuth library: `new Gw2MeApi(access_token)` has the methods `user()`, `accounts()` and `subtoken(accountId)`. In other languages, use the HTTP client of the app.',
      }),
      part({
        when: { ...usesDPoP, library: ['oauth'] },
        content: <p>If you use DPoP, also pass a callback that creates the proof: <Code inline>{'new Gw2MeApi(access_token, { dpop: (params) => createDPoPJwt(params, keyPair) })'}</Code>.</p>,
        prompt: 'For DPoP-bound tokens, `Gw2MeApi` also needs a callback that creates the proof: `new Gw2MeApi(access_token, { dpop: (params) => createDPoPJwt(params, keyPair) })`, with `createDPoPJwt` from `@gw2me/client/dpop` and the ES256 `CryptoKeyPair` used by the OAuth library. It also handles nonces.',
      }),
      ...apiExamples,
      part({
        content: (
          <p>
            If you want to let users change the selected accounts later, consider adding a <b>Manage accounts</b> button that starts the authorization flow
            with <Code inline>prompt=consent</Code>. Without it, gw2.me skips the selection for users who are already connected.
          </p>
        ),
        prompt: 'Recommended, but not required: add a "Manage accounts" button that starts the same authorization flow with `prompt=consent`, so users can change the selected accounts later. Without `prompt=consent`, gw2.me skips the consent screen for users who already granted all scopes, so they can\'t add or remove accounts. Handle the response like any other connection: replace and revoke the old tokens, then load the accounts again.',
      }),
    ],
  },

  {
    id: 'api-keys',
    title: 'Support gw2.me and API keys',
    when: { apiKey: ['keep'] },
    parts: [
      part({
        content: (
          <>
            <p>
              Add one function that returns a token for a Guild Wars 2 account: the stored API key, or a subtoken from gw2.me.
              Use it everywhere you call the Guild Wars 2 API, so the rest of your app doesn&apos;t need to know the difference.
            </p>
            <List>
              <li>Offer gw2.me first and the API key input as an alternative. Existing API keys keep working.</li>
              <li>Compare the account IDs of a user to detect accounts that are available both ways. Show them once and prefer gw2.me.</li>
              <li>Don&apos;t send subtokens through your API key validation. They are longer, have a different format and expire.</li>
              <li>Don&apos;t save subtokens as API keys.</li>
            </List>
          </>
        ),
        prompt: [
          'Add one function that returns a token for a Guild Wars 2 account: the stored API key, or a (cached) subtoken from gw2.me. Use it everywhere the app calls the Guild Wars 2 API, so the rest of the app doesn\'t need to know the difference.',
          '',
          '- Offer gw2.me first and keep the API key input as an alternative. Existing API keys have to keep working without any action by the user.',
          '- Compare the account ID (`id` in `/api/accounts` is the same as `id` in `/v2/account`) to detect accounts of the same user that are available both ways. Show them once and prefer gw2.me. Never match accounts of different users, because accounts can be shared.',
          '- Don\'t send subtokens through the API key validation. They are longer, have a different format (JWT) and expire. Check length limits of columns and inputs, too.',
          '- Never save subtokens as API keys.',
        ].join('\n'),
      }),
    ],
  },

  {
    id: 'migrate-api-keys',
    title: 'Move users from API keys to gw2.me',
    when: { apiKey: ['replace'] },
    parts: [
      part({
        content: (
          <>
            <p>Your app can&apos;t transfer API keys to gw2.me, so every user has to connect once. Support both for a while:</p>
            <List numbered>
              <li>Add one function that returns a token for a Guild Wars 2 account: a subtoken from gw2.me, or the stored API key if the account is not available through gw2.me yet.</li>
              <li>Replace the API key input with the gw2.me button. Existing API keys keep working for now.</li>
              <li>Ask users with an API key to connect with gw2.me, and tell them when API keys stop working.</li>
              <li>After a user connects, compare the account ID with the API keys of the same user to keep their data. Ignore accounts with <Code inline>shared: true</Code>, they belong to someone else. Delete an API key once its account is available through gw2.me.</li>
              <li>After the deadline, delete all remaining API keys and the code for them.</li>
            </List>
            <p>Tell users that they can delete the old API key in their ArenaNet account, unless they use it somewhere else.</p>
          </>
        ),
        prompt: [
          'The app can\'t transfer API keys to gw2.me, so every user has to connect once. Support both for a while:',
          '',
          '1. Add one function that returns a token for a Guild Wars 2 account: a (cached) subtoken from gw2.me, or the stored API key if this account is not available through gw2.me yet. Use it everywhere the app calls the Guild Wars 2 API. Don\'t send subtokens through the API key validation, they have a different format (JWT) and expire.',
          '2. Replace the API key input with the gw2.me button. Existing API keys keep working for now.',
          '3. Show users with an API key a message asking them to connect with gw2.me. Ask the developer for the date when API keys stop working.',
          '4. After a user connects, compare the account ID (`id` in `/api/accounts` is the same as `id` in `/v2/account`) to keep their existing data. Only compare it with API keys and data of the same app user, and ignore accounts with `shared: true`, because they belong to someone else. If the app has no users and stores data by account ID, ask the developer how to match it, because adding an API key to gw2.me is no proof of ownership (see `accounts.verified` above). Only delete an API key once the same account is available to the same user through gw2.me.',
          '5. Prepare the final cleanup (deleting the remaining API keys and the code for them) as a separate change. Don\'t run it or delete any API keys of users who have not connected.',
          '',
          'Tell users that they can delete the old API key at https://account.arena.net/applications, unless they use it somewhere else.',
        ].join('\n'),
      }),
      part({
        when: { platform: withoutServer },
        content: <p>If the API keys are only stored on the devices of your users, your app has to delete them the next time it starts after the deadline.</p>,
        prompt: 'If the API keys are only stored on the devices of the users, the final cleanup has to run in the app: delete the stored API keys the next time it starts after the deadline.',
      }),
    ],
  },

  {
    id: 'tokens',
    title: 'Refresh and revoke tokens',
    when: { goal: usesApi },
    parts: [
      part({
        when: { platform: ['server'] },
        content: (
          <>
            <p>
              If gw2.me responds with <Code inline>401 Unauthorized</Code> or the access token is expired, <Link href="/dev/docs/refresh-tokens">use the refresh token</Link> and
              repeat the request once. Save the new access token and refresh token.
            </p>
            <p>If the refresh fails with <Code inline>invalid_grant</Code>, the user has probably revoked the access. Delete the tokens and show the gw2.me button again.</p>
          </>
        ),
        prompt: 'If gw2.me responds with 401 or the access token is expired, use the refresh token (`POST https://gw2.me/api/token` with `grant_type=refresh_token`, or `gw2me.refreshToken({ refresh_token })` in `@gw2me/client`) and repeat the request once. Only refresh when a token is needed. Save the returned access token and refresh token. Refreshing does not invalidate other access tokens, so parallel refreshes don\'t need a lock. If the refresh fails with `invalid_grant`, the user has probably revoked the access: delete the tokens and show the gw2.me button again. Don\'t delete them for temporary errors. The user could have connected again in the meantime, so only overwrite or delete the stored tokens if the refresh token is still the one you used.',
      }),
      part({
        when: { background: ['yes'] },
        content: (
          <p>
            Do the same in your background jobs. If the access was revoked, stop the jobs for this user and ask them to connect again on their next visit.
            Spread out the jobs of different users and retry later if gw2.me or the Guild Wars 2 API is not available.
          </p>
        ),
        prompt: 'Background jobs have to use the same code to get tokens. If the access was revoked, stop the jobs for this user and ask them to connect again on their next visit. Spread out the jobs of different users and retry with a delay if gw2.me or the Guild Wars 2 API is not available.',
      }),
      part({
        when: { platform: ['client'] },
        content: (
          <p>
            Store the tokens together with the DPoP key pair in IndexedDB. Nobody can use the tokens without the key, and the key can&apos;t be exported.
            Scripts on your page can still use both, so avoid third-party scripts.
          </p>
        ),
        prompt: 'Store the access token, its expiration and the refresh token together with the DPoP key pair in IndexedDB. The key is non-extractable, so stolen tokens can\'t be used elsewhere, but every script on the page can still use both. Point out third-party scripts to the developer, except for `@gw2me/client` with a pinned version and integrity hashes.',
      }),
      part({
        when: { platform: ['native'] },
        content: <p>Store the tokens together with the DPoP key pair in the secure storage of the operating system.</p>,
        prompt: 'Store the access token, its expiration and the refresh token together with the DPoP key pair in the secure storage of the operating system (for example the keychain). If the operating system can create and use the key without exporting it, prefer that. If the app uses a web view with IndexedDB (for example Electron), a non-extractable `CryptoKeyPair` in IndexedDB also works.',
      }),
      part({
        when: { platform: withoutServer },
        content: (
          <>
            <p>
              If gw2.me responds with <Code inline>401 Unauthorized</Code> or the access token is expired, <Link href="/dev/docs/refresh-tokens">use the refresh token</Link> with
              the same key pair and repeat the request once. Save the new access token and refresh token.
            </p>
            <p>If the refresh fails with <Code inline>invalid_grant</Code>, the user has probably revoked the access. Delete the tokens and the key pair, and show the gw2.me button again.</p>
          </>
        ),
        prompt: 'If gw2.me responds with 401 or the access token is expired, use the refresh token (`POST https://gw2.me/api/token` with `grant_type=refresh_token`, `client_id` and a DPoP proof signed by the same key pair) and repeat the request once. Only refresh when a token is needed. Save the returned access token and refresh token and keep the key pair. If the refresh fails with `invalid_grant`, the user has probably revoked the access: delete the tokens and the key pair, and show the gw2.me button again. Don\'t delete them for temporary errors. The error `invalid_dpop_proof` can mean that the clock of the device is wrong. The user could have connected again in another tab or window in the meantime, so only overwrite or delete the stored tokens if the refresh token is still the one you used.',
      }),
      part({
        when: { platform: withoutServer, library: ['gw2me'] },
        content: null,
        prompt: 'Example:',
        code: {
          language: 'ts',
          source: [
            '// `dpop` is the same callback as for the token request, using the key pair stored with the tokens',
            'const token = await gw2me.refreshToken({ refresh_token, dpop });',
          ].join('\n'),
        },
      }),
      part({
        when: { library: ['gw2me'] },
        content: <p>The client library throws a <Code inline>Gw2MeError</Code>. Check <Code inline>error</Code> for the error code and <Code inline>status</Code> for the HTTP status.</p>,
        prompt: '`@gw2me/client` throws a `Gw2MeError` if a request fails. Check `error.error` for the error code (for example `invalid_grant`) and `error.status` for the HTTP status (for example 401). Don\'t compare the message.',
      }),
      part({
        when: { platform: ['client'], library: ['oauth'] },
        content: (
          <Notice>
            Without DPoP there is no refresh token. <Link href="/dev/docs/refresh-tokens#public-applications">Start the authorization flow again</Link> with <Code inline>prompt=none</Code> instead,
            which usually doesn&apos;t need any interaction. If it returns an error, show the gw2.me button and don&apos;t retry automatically.
          </Notice>
        ),
        prompt: 'Only if the app does not use DPoP: there is no refresh token and no key pair, so store the access token in `localStorage`. If gw2.me responds with 401, start the authorization flow again with `prompt=none`, which usually doesn\'t need any interaction. If it returns with an `error`, delete the token and show the gw2.me button. Never retry automatically after an error, to prevent redirect loops. Restore the page the user was on after the redirect.',
      }),
      part({
        when: { platform: ['native'], library: ['oauth'] },
        content: (
          <Notice>
            Without DPoP there is no refresh token. Show the gw2.me button to <Link href="/dev/docs/refresh-tokens#public-applications">start the authorization flow again</Link> instead.
            Don&apos;t open the browser without the user asking for it.
          </Notice>
        ),
        prompt: 'Only if the app does not use DPoP: there is no refresh token and no key pair. If gw2.me responds with 401, delete the token and show the gw2.me button to start the authorization flow again. Don\'t open the browser without the user asking for it.',
      }),
      part({
        when: storesTokensInSession,
        content: <p><Link href="/dev/docs/refresh-tokens#revoke">Revoke</Link> the refresh token when the user disconnects gw2.me or ends the session. This doesn&apos;t affect other sessions.</p>,
        prompt: `Revoke the refresh token when the user disconnects gw2.me or ends the session ${revokeHint}. This also revokes its access tokens, but doesn't affect other sessions. Do the same for expired sessions if the session storage makes this possible.`,
      }),
      part({
        when: { platform: ['server'], goal: ['both'] },
        content: <p><Link href="/dev/docs/refresh-tokens#revoke">Revoke</Link> the refresh token when the user deletes their account or disconnects gw2.me, but not when they log out. Your app stores one set of tokens for each user, so the user might still need them on another device.</p>,
        prompt: `Revoke the refresh token when the user deletes their account or disconnects gw2.me ${revokeHint}. Don't revoke it when the user logs out: the app stores one set of tokens for each user, so the user's other sessions in the app still need them.`,
      }),
      part({
        when: { goal: ['api'], login: ['other'] },
        content: <p><Link href="/dev/docs/refresh-tokens#revoke">Revoke</Link> the refresh token when the user deletes their account or disconnects gw2.me, but not when they log out.</p>,
        prompt: `Revoke the refresh token when the user deletes their account or disconnects gw2.me ${revokeHint}. Don't revoke it when the user logs out of the app.`,
      }),
      part({
        when: storesTokensByUserId,
        content: <p>Let users disconnect gw2.me, which stops the background jobs, deletes the tokens and <Link href="/dev/docs/refresh-tokens#revoke">revokes</Link> the refresh token.</p>,
        prompt: `Let users disconnect gw2.me: stop the background jobs, delete the tokens and revoke the refresh token ${revokeHint}.`,
      }),
      part({
        when: { platform: withoutServer },
        content: <p>When the user logs out or disconnects gw2.me, <Link href="/dev/docs/refresh-tokens#revoke">revoke</Link> the refresh token and delete everything you stored. Other devices have their own tokens and are not affected.</p>,
        prompt: `When the user logs out or disconnects gw2.me, revoke the refresh token ${revokeHint} and delete the tokens and the key pair. Public apps have to send their \`client_id\` and don't need a DPoP proof for this. Without a refresh token, revoke the access token instead. Other devices have their own tokens and are not affected. Also revoke the previous refresh token if the user connects again while there are still tokens stored.`,
      }),
    ],
  },

  {
    id: 'test',
    title: 'Test and launch',
    parts: [
      part({
        content: <p>Try these cases before you launch:</p>,
        prompt: 'Add automated tests where the project has them, with mocked responses of gw2.me. Cover these cases, or list them for the developer to test:',
      }),
      part({
        listItems: true,
        content: (
          <>
            <li>Connect for the first time, and a second time when the access is already granted.</li>
            <li>Cancel the authorization on gw2.me.</li>
            <li>Open the callback with a wrong <Code inline>state</Code>.</li>
          </>
        ),
        prompt: '- Connect for the first time, and a second time when the access is already granted.\n- Cancel the authorization on gw2.me.\n- Open the callback with a wrong `state`.',
      }),
      part({
        when: { goal: usesApi },
        listItems: true,
        content: (
          <>
            <li>Select multiple Guild Wars 2 accounts. If you added a <b>Manage accounts</b> button, use it to change the selection.</li>
            <li>Use an account with an API key that is missing permissions.</li>
            <li>Use your app in two browsers or on two devices at the same time.</li>
            <li>Replace the stored access token with an invalid value to test the refresh.</li>
            <li>Remove the access under <Link href="/applications">Authorized Applications</Link>, then use your app again.</li>
          </>
        ),
        prompt: '- Select multiple Guild Wars 2 accounts. If there is a "Manage accounts" button, use it to change the selection.\n- Use an account with an API key that is missing permissions.\n- Use the app in two browsers or on two devices at the same time.\n- Replace the stored access token with an invalid value to test the refresh.\n- Remove the access at https://gw2.me/applications, then use the app again.',
      }),
      part({
        when: { login: ['other'], goal: ['login', 'both'] },
        listItems: true,
        content: (
          <>
            <li>Log in with your other login, with and without a connected gw2.me user.</li>
            <li>Connect a gw2.me user that is already connected to a different account.</li>
          </>
        ),
        prompt: '- Log in with the other login, with and without a connected gw2.me user.\n- Connect a gw2.me user that is already connected to a different account.',
      }),
      part({
        when: { login: ['other'], goal: ['api'] },
        listItems: true,
        content: <li>Connect a second time with a different gw2.me user.</li>,
        prompt: '- Connect a second time with a different gw2.me user.',
      }),
      part({
        when: { apiKey: ['keep', 'replace'] },
        listItems: true,
        content: (
          <>
            <li>Use your app with an existing API key, before and after connecting the same account with gw2.me.</li>
          </>
        ),
        prompt: '- Use the app with an existing API key, before and after connecting the same account with gw2.me.',
      }),
      part({
        content: (
          <p>
            Then add an image, description and privacy policy to your <Link href="/dev/applications">application</Link>, and mention gw2.me in your privacy policy.
            To show it on the <Link href="/discover">Discover</Link> page, add a public URL and make it public. Also check the <Link href="/dev/docs/best-practices">best practices</Link>.
          </p>
        ),
        prompt: 'Remind the developer to add an image, description and privacy policy to the application at https://gw2.me/dev/applications, and to mention gw2.me in the privacy policy of the app. To show the app on https://gw2.me/discover, it needs a public URL and has to be public. Also check https://gw2.me/dev/docs/best-practices.md.',
      }),
    ],
  },
];

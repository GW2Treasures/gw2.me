# `@gw2me/client`

This is a client library to interact with the gw2.me API.

If you are adding gw2.me to your application for the first time, start with the [Integration Guide](https://gw2.me/dev/docs/integration-guide).

## Installation

```
npm i @gw2me/client
```

### Without a build step

You can also load the library directly in the browser, for example from [jsDelivr](https://www.jsdelivr.com/package/npm/@gw2me/client) with an [import map](https://developer.mozilla.org/docs/Web/HTML/Reference/Elements/script/type/importmap):

```html
<script type="importmap">
{
  "imports": {
    "@gw2me/client": "https://cdn.jsdelivr.net/npm/@gw2me/client@<version>/dist/index.js",
    "@gw2me/client/pkce": "https://cdn.jsdelivr.net/npm/@gw2me/client@<version>/dist/pkce.js",
    "@gw2me/client/dpop": "https://cdn.jsdelivr.net/npm/@gw2me/client@<version>/dist/dpop.js"
  },
  "integrity": {
    "https://cdn.jsdelivr.net/npm/@gw2me/client@<version>/dist/index.js": "sha256-<hash>",
    "https://cdn.jsdelivr.net/npm/@gw2me/client@<version>/dist/pkce.js": "sha256-<hash>",
    "https://cdn.jsdelivr.net/npm/@gw2me/client@<version>/dist/dpop.js": "sha256-<hash>",
    "https://cdn.jsdelivr.net/npm/@gw2me/client@<version>/dist/<other file>.js": "sha256-<hash>"
  }
}
</script>

<script type="module">
  import { Gw2MeClient, Scope } from '@gw2me/client';
  import { generatePKCEPair } from '@gw2me/client/pkce';

  const gw2me = new Gw2MeClient({ client_id: '<client_id>' });
</script>
```

Replace `<version>` with the exact [latest version](https://data.jsdelivr.com/v1/packages/npm/@gw2me/client/resolved). The hashes are available at `https://data.jsdelivr.com/v1/packages/npm/@gw2me/client@<version>?structure=flat`. Add all `.js` files in `dist` to `integrity`, because the modules also import other files.

If you don't want to use a CDN, copy all `.js` files in `dist` of the npm package to your project and use their paths in the import map.

## API

This section shows basic examples and concepts on how to use the different functions provided by this library. For all parameters, please check the typescript types.

### `Gw2MeClient`

The `Gw2MeClient` class is the main entry point into using this library. You can pass your client id and, for confidential clients, the optional client secret. The second optional parameter takes an options object, which currently can be used to override the `url` of gw2.me, for example when developing against a local instance.

All these functions are usually also provided by default OAuth2 libraries. If you just care about accessing the gw2.me specific APIs, you can skip this section and continue to [`Gw2MeApi`](#gw2meapi).


```ts
const client = new Gw2MeClient(client: { client_id: string, client_secret?: string }, options?: Partial<{ url: string }>)
```

#### `getAuthorizationUrl`

`client.getAuthorizationUrl` can be used to create a authorization url. You can read more about the available parameters on https://gw2.me/dev/docs/access-tokens.

```ts
// create auth url
const authUrl = client.getAuthorizationUrl({
  redirect_uri: 'https://example.com/auth/callback',
  scopes: [Scope.Identify],
  // ...additional properties here
});

// redirect the user to the auth url
location.href = authUrl;
```

#### `pushAuthorizationRequest`

`client.pushAuthorizationRequest` can be used for Pushed Authorization Requests (PAR). Read more about PAR on https://gw2.me/dev/docs/access-tokens#par.

```ts
// create pushed authorization request
const pushedRequest = await client.pushAuthorizationRequest({
  redirect_uri: 'https://example.com/auth/callback',
  scopes: [Scope.Identify],
  // ...additional properties here
});

// get url for the pushed authorization request
const authUrl = client.getAuthorizationUrl(pushedRequest);

// redirect the user to the auth url
location.href = authUrl;
```

#### `parseAuthorizationResponseSearchParams`

`client.parseAuthorizationResponseSearchParams` parses search url parameters to extract the code or error.

```ts
const searchParams = new URLSearchParams(location.search);
const { code } = client.parseAuthorizationResponseSearchParams(searchParams);
```


#### `getAccessToken`

`client.getAccessToken` exchanges an authorization code for an access token, which can be used to call the gw2.me API. The `redirect_uri` has to be the same as in the authorization request.

```ts
const accessToken = await client.getAccessToken({
  code,
  redirect_uri: 'https://example.com/auth/callback',
});
```

#### `refreshToken`

`client.refreshToken` uses a refresh token to receive a new access token. See https://gw2.me/dev/docs/refresh-tokens for more information on refreshing tokens.

```ts
const accessToken = await client.refreshToken({ refresh_token });
```

Public clients only receive a refresh token if they use [DPoP](#dpop), and have to pass the `dpop` callback using the same key pair when refreshing.

#### `revokeToken`

`client.revokeToken` can be used to revoke a (access or refresh) token that is no longer needed.

```ts
await client.revokeToken({ token });
```

#### `introspectToken`

`client.introspectToken` returns information about an access or refresh token.

```ts
const info = await client.introspectToken({ token });
```

### `Gw2MeApi`

The `Gw2MeApi` class provides access to the gw2.me API. This can be useful even if using a standard OAuth2 library for the initial OAuth2 flow instead of the functions described above.

```ts
const api = client.api(accessToken);
```

#### `user`

`api.user` returns the current user. See https://gw2.me/dev/docs/users for more information.

```ts
const user = await api.user();
```

#### `saveSettings`

`api.saveSettings` stores settings for the current user. See https://gw2.me/dev/docs/users for more information.

```ts
await api.saveSettings({ foo: 'bar' });
```

#### `accounts`

`api.accounts` gets all the authorized Guild Wars 2 accounts for the current user. See https://gw2.me/dev/docs/gw2-api#accounts for more information.

```ts
const accounts = await api.accounts();
```

#### `subtoken`

`api.subtoken` requests a subtoken for the given account of the user. The subtoken can be used to make authenticated requests against the official Guild Wars 2 API. See https://gw2.me/dev/docs/gw2-api#subtoken for more information.

```ts
const subtoken = await api.subtoken(accountId);

// you can also request a limited set of permissions
const subtoken = await api.subtoken(accountId, { permissions: ['account'] });
```

### FedCM

FedCM is a browser API for privacy-preserving federated authentication without the need for third-party cookies and redirects. It is described in more detail on https://gw2.me/dev/docs/fed-cm.

```ts
// check if FedCM is supported in the current browser
const isSupported = client.fedCM.isSupported();

// initiate a FedCM request
const { token: code } = await client.fedCM.request({
  scopes: [Scope.Identify],
  ...challenge, // see PKCE below
  // ...additional properties here
});

// The received code can now be exchanged for an access token using the regular client functions
const accessToken = await client.getAccessToken({ code, code_verifier, redirect_uri: 'fed-cm' });
```

### PCKE

Proof Key for Code Exchange (PKCE) is a method to prevent code interception attacks. You can read more about it on https://gw2.me/dev/docs/access-tokens#pkce. It is highly recommended you use PKCE.

This library provides a helper functions to generate code challenges.

```ts
import { generatePKCEPair } from '@gw2me/client/pkce';

const { code_verifier, challenge } = await generatePKCEPair();

// pass the generated challenge when creating the authorization url
const authUrl = client.getAuthorizationUrl({
  redirect_uri: 'https://example.com/auth/callback',
  scopes: [Scope.Identify],
  ...challenge,
  // ...additional properties here
});  

// ...

// later use the verifier when exchanging the code for the access token
const accessToken = await client.getAccessToken({
  code,
  code_verifier,
  redirect_uri: 'https://example.com/auth/callback',
});
```

### DPoP

DPoP is a method to prevent replay attacks by binding the access token to the client. You can read more about DPoP on https://gw2.me/dev/docs/access-tokens#dpop.

All client functions that can use DPoP take a `dpop` callback as parameter, which should return the DPoP proof. This library exports some basic functions to get you started with using DPoP.

```ts
import { generateDPoPKeyPair, createDPoPJwt, jwkThumbprint } from '@gw2me/client/dpop';

// create a DPoP key pair
const dpop = await generateDPoPKeyPair();
// TODO: store the dpop keys securely, as dpop bound tokens can only be used in combination with these keys

// create a DPoP bound authorization url by passing the thumbprint of the public key
const authUrl = client.getAuthorizationUrl({
  // ...
  dpop_jkt: await jwkThumbprint(dpop.publicKey)
});

// ...

// later exchange code for access token
const accessToken = await client.getAccessToken({
  code,
  redirect_uri: 'https://example.com/auth/callback',
  dpop: (params) => createDPoPJwt(params, dpop),
});
```

If gw2.me requires a nonce, the request is automatically sent again with the nonce, so the `dpop` callback can be called multiple times. If you don't use `createDPoPJwt`, make sure to create a new proof for each call and to include `params.nonce` as `nonce` claim if it is set.

### Errors

All functions throw a `Gw2MeError` if gw2.me returns an error. `error` is the error code (if there is one) and `status` is the HTTP status of the response.

```ts
import { Gw2MeError } from '@gw2me/client';

try {
  const accessToken = await client.refreshToken({ refresh_token });
} catch(error) {
  if(error instanceof Gw2MeError && error.error === 'invalid_grant') {
    // the refresh token is not valid anymore, the user has to authorize the application again
  }
}
```

`parseAuthorizationResponseSearchParams` throws a `Gw2MeOAuthError` (which is also a `Gw2MeError`) if the authorization failed, for example with the error `access_denied` if the user canceled.

## License

**@gw2me/client** is licensed under the [MIT License](./LICENSE).

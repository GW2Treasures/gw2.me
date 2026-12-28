---
title: Federated Credential Management (FedCM)
description: Use Federated Credential Management (FedCM) to let users sign in to your website with gw2.me.
---

> [!WARNING]
> FedCM support in gw2.me is still **experimental**.

FedCM is a browser API for privacy-preserving federated authentication without the need for third-party cookies and redirects.
You can read more about FedCM on [MDN](https://developer.mozilla.org/en-US/docs/Web/API/FedCM_API)
or [Google for Developers](https://developers.google.com/privacy-sandbox/cookies/fedcm).
FedCM is still an experimental technology only available in Chrome based browsers at the moment, though other browsers are working on implementing it already.
The use of FedCM with gw2.me is optional.

It is recommended that you use the [gw2.me JavaScript library](/dev/docs/libraries) to initialize FedCM Authentication on your website.
The FedCM config for gw2.me is available `https://gw2.me/fed-cm/config.json` in case you manually want to request authorization.

## Request FedCM {#request}

FedCM is an alternative to redirecting the user to the OAuth2 authorization page described in [Getting OAuth Access Tokens](/dev/docs/access-tokens).
Instead the user will be shown a browser dialog where they can grant permission to sign in.

It is possible to request specific [scopes](/dev/docs/scopes) when using FedCM in browsers supporting FedCM params (Chrome 132+).
If the user has not granted these scopes before, the user will be shown an authorization dialog using the FedCM Continuation API.
This dialog can also be shown if all scopes are already granted, for example if the user has to confirm their username first.
If the browser does not support FedCM params, the scopes will default to `identify email` in addition to all previously granted scopes.

[PKCE](/dev/docs/access-tokens#pkce) is required when using FedCM.

It is only possible to initialize FedCM authentication from an origin which matches one of the registered OAuth2 redirect URLs.

To request authentication via FedCM with the gw2.me JavaScript library, call `gw2me.fedCM.request()`.
This will return a `Promise<Credential | null>` that resolves to a `Credential` when the authentication is successful,
or `null` in case the authorization fails. The `Credential` contains a string property `token`,
which is an OAuth2 authorization code. This authorization code can be exchanged for an access token as described in [Access Token](/dev/docs/access-tokens#access-token). `fed-cm` can be used as `redirect_uri`.

## Params {#params}

The following `params` are currently supported when requesting FedCM.

| Parameter | Type | Description |
| --- | --- | --- |
| `scope` (optional) | `String` | List of [scopes](/dev/docs/scopes) separated by spaces. Defaults to `identify email`. |
| `include_granted_scopes` (optional) | `Boolean` | Include all previously granted scopes (see [Incremental Authorization](/dev/docs/access-tokens#incremental-authorization)). Defaults to `true`. |
| `code_challenge` (optional) | `String` | [PKCE](/dev/docs/access-tokens#pkce) challenge. Required for public applications. |
| `code_challenge_method` (optional) | `"S256"` | [PKCE](/dev/docs/access-tokens#pkce) challenge method. Only SHA-256 is supported. |

For backwards compatibility with browsers that do not support `params` yet, the deprecated `nonce` can be used
for the PKCE challenge by passing it in the form of `"S256:<code_challenge>"`

Check [the FedCM epic on GitHub](https://github.com/GW2Treasures/gw2.me/issues/1818) to see which
additional features are planned in the future.

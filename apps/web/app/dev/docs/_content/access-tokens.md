---
title: Getting OAuth Access Tokens
description: Learn how to authorize users with OAuth 2.0 and PKCE to get gw2.me access tokens for your application.
---

To access gw2.me APIs to get info about the user or generate subtokens to access the Guild Wars 2 API you will need an access token. To get an access token the user needs to authorize your application first.

If you are integrating gw2.me for the first time, start with the [Integration Guide](/dev/docs/integration-guide).

## User Authorization {#user-authorization}

The first step is to get the user to authorize your application's access.
Navigate the user to `https://gw2.me/oauth2/authorize`.
If your application is a website, you can for example use a hyperlink, a form or a redirect.
Native and mobile applications should open the default browser.
Don't use iframes or embedded browsers.

You can also used [Pushed Authorization Requests (PAR)](#par).

| Parameter | Type | Description |
| --- | --- | --- |
| `response_type` | `"code"` | Must be `code` for authorization code grant. Other grants are not supported at the moment. |
| `redirect_uri` | `URL` | The URL the user will be redirected back to after authorization. Must exactly match a URL configured in your application settings, only the port of loopback IPs (`127.0.0.1` and `[::1]`) can vary. Must use `https` (`http` is only allowed for loopback IPs, `localhost` and `*.localhost`) or a private-use scheme containing a period (for example `com.example.app:/callback`), and must not include a fragment. |
| `client_id` | `String` | The `client_id` of your application. |
| `scope` | `String` | List of [scopes](/dev/docs/scopes) separated by spaces. |
| `include_granted_scopes` (optional) | `"true"` | If this parameter is `true`, all previously authorized scopes will be included. This can be used for [incremental authorization](#incremental-authorization). |
| `prompt` (optional) | `"none" \| "consent"` | With `none`, no consent screen will be shown. If the user is not logged in or has not previously authorized all requested scopes, this will return an error. With `consent`, the consent screen is always displayed. If no value is specified and the user has not previously authorized access, the user will be shown a consent screen. Subsequent requests will not show the consent screen. |
| `state` (optional) | `String` | Recommended string to improve security by preventing Cross-Site Request Forgery (CSRF) attacks. If the state returned to your redirect url does not match the state you provided in the request, the response should be ignored. The state string should be randomly generated and unique for each OAuth request. |
| `code_challenge` (optional) | `String` | [PKCE](#pkce) challenge. Required for public applications. |
| `code_challenge_method` (optional) | `"S256"` | [PKCE](#pkce) challenge method. Only SHA-256 is supported. |
| `dpop_jkt` (optional) | `String` | JWK Thumbprint of the public key used for [DPoP](#dpop). |
| `verified_accounts_only` (optional) | `"true"` | Only allow the user to select verified accounts. Shared accounts are hidden. This requires the [`accounts.verified` scope](/dev/docs/scopes). |

An example request could look like this (URL formatted for better readability)

```url
https://gw2.me/oauth2/authorize?client_id=1554a6a3-8b8e-4ba7-9c5f-80576d081e10&response_type=code&redirect_uri=https%3A%2F%2Fexample.com%2Fcallback&scope=identify+email+gw2%3Aaccount&state=SaOfpb7Ny9mbV6EPCUDcnQ&code_challenge=oFtTjTxdlTh9Tdwe8Rpbly8Qy8AL5rfKc9aueH_PmZM&code_challenge_method=S256
```

If the user is not logged in to gw2.me yet, they get asked to login first. The user is then presented with a authorization page that shows your applications name, icon and all required scopes. If you requested any scopes for the Guild Wars 2 API, the user has to select at least one Guild Wars 2 account. The user can also add additional accounts on this screen. In some cases, gw2.me asks the user to do something else first, for example to confirm their username.

After the user authorized your application, the user is redirected to the specified `redirect_uri`.

If the authorization was successful, the url will contain the query parameter `code` with an authorization code that needs to be exchanged for an access token in the next step.

```url highlight=code
https://example.com/callback?state=SaOfpb7Ny9mbV6EPCUDcnQ&iss=https%3A%2F%2Fgw2.me&code=ciA-F7NVbINw1dcEVeYdww
```

If the authorization was not successful, the url will contain the `error` and `error_description` query parameters detailing the reason.

```url highlight=error,error_description
https://example.com/callback?state=SaOfpb7Ny9mbV6EPCUDcnQ&iss=https%3A%2F%2Fgw2.me&error=access_denied&error_description=user+canceled+authorization
```

The url for both the success and error response will always contain `iss` and
(if passed to the authorization request) `state`, both of which should be verified.
See [Issuer Identification](#issuer-identification) for more details on the `iss` parameter.

## Access Token {#access-token}

Next you will have to exchange the authorization code obtained in the first step for an access token (and [refresh token](/dev/docs/refresh-tokens)).

You will have to make a POST request with `Content-Type: application/x-www-form-urlencoded` to `https://gw2.me/api/token` with the following parameters included in the body.

| Parameter | Type | Description |
| --- | --- | --- |
| `grant_type` | `"authorization_code"` | Should be `authorization_code` to exchange your authorization code for an access token. |
| `code` | `String` | The authorization code received as callback from the authorization request. |
| `client_id` | `String` | The `client_id` of your application. |
| `client_secret` (optional) | `String` | The `client_secret` of your application. Only required for your confidential applications. |
| `redirect_uri` | `String` | This must be the same `redirect_uri` as used in the authorization request. For codes received from [FedCM](/dev/docs/fed-cm), `fed-cm` can be used. |
| `code_verifier` (optional) | `String` | PKCE challenge verifier used to calculate `code_challenge`. |

Confidential applications have to authenticate themselves using their client secret.
The client secret can either be passed using "Basic" HTTP Authentication (also called `client_secret_basic` in the context of OAuth2),
using the `client_id` as username and the `client_secret` as password,
or by using `client_secret_post` auth, passing the `client_secret` as
body parameter as part of the token request.

To use [DPoP](#dpop), include a proof in the `DPoP` header. Public applications only receive a refresh token if they use DPoP.

Each authorization code can only be used once. If a code is used again, the request is denied and all tokens issued for that code are revoked.

If the request is successful, the response will contain the access token used to access any other API endpoints.

```json
{
  "access_token": "xl1eSPfCpUNdQiIPe4TAag",
  "issued_token_type": "urn:ietf:params:oauth:token-type:access_token",
  "token_type": "Bearer",
  "expires_in": 604800,
  "refresh_token": "mcn6FMwoiufzqcBDVwzOnz_NvGn-1ezzRKIm7vN_bsk",
  "scope": "identify accounts gw2:account"
}
```

## Next Steps {#next-steps}

- [Refresh Tokens](/dev/docs/refresh-tokens) when they expire.
- [Generate a Guild Wars 2 Subtoken](/dev/docs/gw2-api) to access the Guild Wars 2 API.
- Check the [API Reference](/dev/docs/api-reference) for a list of all available APIs.

## Incremental Authorization {#incremental-authorization}

It is best practice to only request access to scopes at the time you need them.
Users are more likely to authorize your app if you require fewer permissions and the
user knows what the different permissions are used for.
You can request additional scopes later by navigating the user to the authorization page again.
If you include the `include_granted_scopes` query parameter
when requesting user authorization, the access token will include all requested scopes
in addition to all previously granted scopes.

For example you could just request the `identify` scope at log in,
and then later request additional permissions once the user starts a specific workflow in your app.
If the user logs in again later, the granted scopes would usually not include the scopes required by the advanced workflow.
But if the login request contains `include_granted_scopes`, the access token
generated by the login will already contain those extra scopes, because they were granted before.

## Replacing Existing Tokens {#replacing-tokens}

Additional scopes are not added to tokens you already have. Every completed authorization creates a new set of tokens,
and the previous tokens stay valid with their original scopes. After requesting additional scopes, replace the old tokens:

1. Exchange the authorization code for new tokens.
2. Make sure the new tokens belong to the same user, as the user could have switched to a different gw2.me account.
3. Store the new tokens in place of the old ones.
4. [Revoke](/dev/docs/refresh-tokens#revoke) the old refresh token, which also revokes its access tokens.
   Public applications that don't use [DPoP](#dpop) don't have a refresh token and revoke the old access token instead.

Only revoke the tokens you are replacing. Other tokens of the same user, for example from a different device, should be kept.

The selected Guild Wars 2 accounts are shared between all tokens your application has for a user.
If the user only changes the selected accounts, your existing tokens can access the new selection immediately.

## Proof Key for Code Exchange (PKCE) {#pkce}

Proof Key for Code Exchange (PKCE) is a method to prevent code interception attacks.
PKCE is required for public applications, and recommended for confidential applications.
The method is described in the [RFC 7636 - Proof Key for Code Exchange by OAuth Public Clients](https://datatracker.ietf.org/doc/html/rfc7636).

1. First your application has to generate a high-entropy cryptographic random string called `code_verifier`.
2. You then have to hash the `code_verifier` using SHA-256.
3. When you request authorization, you pass the generated hash as `code_challenge` and set `code_challenge_method` to `S256`.
4. After authorization, you now add the `code_verifier` to the access token request.
5. The server verifies the the `code_verifier` by comparing its hash with the earlier provided `code_challenge`. Only if it matches the server responds with an access token.

## Demonstration Proof of Possession (DPoP) {#dpop}

DPoP is a method to prevent replay attacks by binding the access token to the client and
is described in [RFC 9449](https://datatracker.ietf.org/doc/html/rfc9449).

Access tokens can be bound to a specific client by supplying a DPoP proof in a `DPoP` header.
The DPoP proof is a signed JWT that contains the public key used to sign the proof as `jwk` in its header.
The supported algorithms are listed in the [Authorization Server Metadata](/dev/docs#urls).
DPoP bound access tokens use the `DPoP` token type instead of `Bearer`.
The `DPoP` proof header must be included in all requests using DPoP bound tokens to the API.
Create a new proof for each request, as proofs are only valid for a few seconds after they were issued (`iat`).
Proofs sent to the API must include the `ath` claim (the base64url-encoded SHA-256 hash of the access token).

Authorization codes (both generated by the regular authorization flow and PAR) can also be DPoP-bound,
by sending the JWK thumbprint of the DPoP public key as `dpop_jkt` parameter in the authorization request or
by sending a DPoP proof header for PAR.
When exchanging a DPoP-bound authorization code, the token request must include a DPoP proof signed with the same key.
Proofs sent to the token endpoint and to PAR must not include the `ath` claim, as no access token is presented there.

Clients must support [DPoP nonces](https://datatracker.ietf.org/doc/html/rfc9449#section-8) and use them when requested by the server with a `use_dpop_nonce` error.

Public clients only receive a refresh token if the token request includes a DPoP proof.
The refresh token is bound to the key used to sign the proof, and [refreshing the access token](/dev/docs/refresh-tokens#refresh-token)
requires a proof signed with the same key.

Refresh tokens for confidential clients are never DPoP-bound, as they are already sender-constrained using client authorization.

Generate a new key pair for each authorization request. Multiple access tokens can be bound to the same key,
but `dpop_jkt` only protects against authorization code injection if the key is unique.

The key pair has to be stored in a secure storage. Confidential applications should store it in a secure Database,
client-side web applications should store it as a non-exportable CryptoKeyPair in IndexedDB,
and native clients should use secure APIs provided by the operating system.

## Issuer Identification {#issuer-identification}

The authorization response contains the `iss` parameter.
This parameter is part of [RFC 9207 - OAuth 2.0 Authorization Server Issuer Identification](https://datatracker.ietf.org/doc/html/rfc9207) and
contains the issuer identifier, which is always `https://gw2.me` for gw2.me.

All clients should verify that this parameter exactly matches to prevent mix-up attacks.

## Pushed Authorization Requests (PAR) {#par}

Pushed Authorization Requests ([RFC 9126](https://datatracker.ietf.org/doc/html/rfc9126))
are a confidential and integrity-protected alternative to directly requesting the authorization.
PAR allows gw2.me to authenticate the client before any user interaction happens. Thanks to this added security,
redirect URIs don't have to be pre registered for confidential clients, unless they use a private-use scheme.
All other requirements for redirect URIs still apply.

To push an authorization request to gw2.me, post the same parameters as for the
normal `/oauth2/authorize` endpoint described
in [User Authorization](#user-authorization) as `application/x-www-form-urlencoded` to
the `/oauth2/par` endpoint.

A request could look like this (formatted for better readability):

```http
POST /oauth2/par
Host: gw2.me
Content-Type: application/x-www-form-urlencoded

&client_id=1554a6a3-8b8e-4ba7-9c5f-80576d081e10
&response_type=code
&redirect_uri=https%3A%2F%2Fexample.com%2Fcallback
&scope=identify+email+gw2%3Aaccount
&state=SaOfpb7Ny9mbV6EPCUDcnQ
&code_challenge=oFtTjTxdlTh9Tdwe8Rpbly8Qy8AL5rfKc9aueH_PmZM
&code_challenge_method=S256
```

The server will respond with a `request_uri`:

```json
{
  "request_uri": "urn:ietf:params:oauth:request_uri:5aac9d50-43de-4dd6-9693-a0e2ac48271f",
  "expires_in": 60
}
```

The received `request_uri` can then be passed to to the normal authorize endpoint,
together with the `client_id`, to continue with the normal OAuth2 authorization flow.

```url
https://gw2.me/oauth2/authorize?client_id=1554a6a3-8b8e-4ba7-9c5f-80576d081e10&request_uri=urn:ietf:params:oauth:request_uri:5aac9d50-43de-4dd6-9693-a0e2ac48271f
```

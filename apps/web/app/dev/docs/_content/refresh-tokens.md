---
title: Refreshing Access Tokens
description: Learn when and how to use refresh tokens to get fresh gw2.me access tokens.
---

Access tokens will expire after some time.
When you get a token, the `expires_in` field indicates how long, in seconds,
the token is valid for. When a token expires, it becomes invalid.
If you call a API endpoint with an invalid token, the request returns 401 Unauthorized.

Confidential applications, and public applications using [DPoP](/dev/docs/access-tokens#dpop), can refresh an expired access token using
the `refresh_token` you received along with your access token.

## Public Applications {#public-applications}

Public applications only receive a refresh token if they use [DPoP](/dev/docs/access-tokens#dpop).
The refresh token is bound to the DPoP key, so you have to store the key pair together with the refresh token.
If the key pair is lost, the refresh token can't be used anymore.

To get a new access token without a refresh token, send the user through
the [authorization flow](/dev/docs/access-tokens#user-authorization) again.
This usually requires no user interaction: If the user is still logged in to gw2.me and has already authorized
all requested scopes, the consent screen is skipped and the user is immediately redirected back to your application.

Set `prompt=none` if you never want to show a login or consent screen, for example when getting a new token
without the user having clicked a login button. If the user is not logged in, has not authorized all requested scopes, or has to do something on gw2.me first (for example confirm their username),
they are redirected back to your application with `error=access_denied`.
In this case, show a login button that starts the flow without `prompt=none`.

## When to Refresh {#when-to-refresh}

You should not proactively get a new access token when the old token expires,
because you might not need the access token in the near future. Instead you should only
get a fresh token when you need it and the access token is invalid.
Access tokens can also become invalid for other reasons, before the expiration is reached,
so it is a good practice to handle the 401 Unauthorized response and get a new token only when required.

## Using a Refresh Token {#refresh-token}

To get a fresh access token, send a POST request with `Content-Type: application/x-www-form-urlencoded` to `https://gw2.me/api/token` with the following parameters included in the body.

| Parameter | Type | Description |
| --- | --- | --- |
| `grant_type` | `"refresh_token"` | Must be `refresh_token` to receive a fresh access token. |
| `refresh_token` | `String` | The `refresh_token`. |
| `client_id` | `String` | The `client_id` of your application. |
| `client_secret` (optional) | `String` | The `client_secret` of your application. Only required for confidential applications. |

Public applications also have to include a `DPoP` header with a [DPoP proof](/dev/docs/access-tokens#dpop),
signed with the same key that was used when the refresh token was issued. The new access token is bound to this key as well.

The response will contain a fresh access token and the refresh token.
Always store the `refresh_token` from the response, as it could be different from the one you used.

Existing tokens stay valid when you refresh an access token or when the user authorizes your application again, for example on another device.

If the request to refresh the access token fails, the refresh token might have become invalid.
You then should use the normal [OAuth flow](/dev/docs/access-tokens) again to
get a new access and refresh token.

## Revoking Tokens {#revoke}

When your application no longer needs a token, you can revoke it by sending a POST request
with `Content-Type: application/x-www-form-urlencoded` to `https://gw2.me/api/token/revoke`
([RFC 7009](https://datatracker.ietf.org/doc/html/rfc7009)).

| Parameter | Type | Description |
| --- | --- | --- |
| `token` | `String` | The refresh token or access token to revoke. |
| `client_id` | `String` | The `client_id` of your application. |
| `client_secret` (optional) | `String` | The `client_secret` of your application. Only required for confidential applications. |

Revoking a refresh token also revokes its access tokens. Revoking an access token only revokes that token.
Other tokens of the same user are not affected.

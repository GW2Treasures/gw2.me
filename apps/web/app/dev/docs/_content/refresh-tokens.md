---
title: Refreshing Access Tokens
description: Learn when and how to use refresh tokens to get fresh gw2.me access tokens.
---

Access tokens will expire after some time.
When you get a token, the `expires_in` field indicates how long, in seconds,
the token is valid for. When a token expires, it becomes invalid.
If you call a API endpoint with an invalid token, the request returns 401 Unauthorized.

Only confidential applications can refresh an expired access token using
the `refresh_token` you received along with your access token.

## Public Applications {#public-applications}

Public applications do not receive a refresh token. To get a new access token, send the user through
the [authorization flow](/dev/docs/access-tokens#user-authorization) again.
This usually requires no user interaction: If the user is still logged in to gw2.me and has already authorized
all requested scopes, the consent screen is skipped and the user is immediately redirected back to your application.

Set `prompt=none` if you never want to show a login or consent screen, for example when getting a new token
without the user having clicked a login button. If the user is not logged in or has not authorized all requested scopes,
they are redirected back to your application with `error=access_denied`.
In this case, show a login button that starts the flow without `prompt=none`.

## When to Refresh {#when-to-refresh}

You should not proactively get a new access token when the old token expires,
because you might not need the access token in the near future. Instead you should only
get a fresh token when you need it and the access token is invalid.
Access tokens can also become invalid for other reasons, before the expiration is reached,
so it is a good practice to handle the 401 Unauthorized response and get a new token only when required.

## Using a Refresh Token {#refresh-token}

To get a fresh access token as a confidential application, send a POST request with `Content-Type: application/x-www-form-urlencoded` to `https://gw2.me/api/token` with the following parameters included in the body.

| Parameter | Type | Description |
| --- | --- | --- |
| `grant_type` | `"refresh_token"` | Must be `refresh_token` to receive a fresh access token. |
| `refresh_token` | `String` | The `refresh_token`. |
| `client_id` | `String` | The `client_id` of your application. |
| `client_secret` | `String` | The `client_secret` of your application. |

The response will contain a fresh access token and also a new refresh token.

Each refresh token can only be used once.
For this reason you should make sure that your application,
when it is multi-threaded or using multiple workers or processes,
only makes one single request to refresh the token. Using a refresh token
multiple times could mean that the refresh token is compromised and might lead
to gw2.me invalidating your authorization.

If the request to refresh the access token fails, the refresh token might have become invalid.
You then should use the normal [OAuth flow](/dev/docs/access-tokens) again to
get a new access and refresh token.

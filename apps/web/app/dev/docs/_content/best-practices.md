---
title: Best Practices
description: Best practices for integrating gw2.me into your application.
---

These are some best practices you should follow when integrating gw2.me into your application.

## Scopes {#scopes}

Always require the minimal scopes your application needs to function. You can use [Incremental Authorization](/dev/docs/access-tokens#incremental-authorization) to request more optional scopes for advanced workflows later. Do not include scopes your application might need only in the future, instead reauthorize the user once your application includes the feature that require more scopes.

## State {#state}

Always use the `state` for [User Authorization](/dev/docs/access-tokens#user-authorization) to prevent Cross-Site Request Forgery (CSRF) attacks.

## Invalid Tokens {#invalid-tokens}

Access and refresh tokens can become invalid for a number of reasons. Handle errors in your application and either [refresh invalid access tokens](/dev/docs/refresh-tokens) or restart the authorization flow to get fresh tokens.

## Prompt {#consent}

Do not use `prompt=consent` for user login (see [User Authorization](/dev/docs/access-tokens#user-authorization)). Without setting the `prompt` users who have already authorized your application will not be show the consent screen again and the login flow is faster and less disruptive.

If you want to allow users to change the account selection, consider adding a "Manage accounts" button after login that starts the flow with `prompt=consent` in your application instead.

## Security {#security}

Make sure your application follows security best practices and does not leak any user data.

## Branding {#branding}

Follow our [branding guidelines](/dev/docs/branding).

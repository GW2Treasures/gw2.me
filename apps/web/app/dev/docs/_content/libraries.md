---
title: Client Libraries
description: Official and third-party client libraries and example projects for integrating gw2.me.
---

gw2.me provides the following client libraries to use instead of manually making all the requests. For the authentication flow, existing OAuth 2.0 libraries will also work, though they don't provide the gw2.me specific requests like getting the accounts or creating a Guild Wars 2 API subtoken.

| Language | Library | Description |
| --- | --- | --- |
| JavaScript/TypeScript | [@gw2me/client](https://www.npmjs.com/package/@gw2me/client) | Fully typed JavaScript library for Node.js and browsers to access all gw2.me APIs and to create authorization URLs. |

## Tested OAuth 2.0 libraries {#tested-libraries}

gw2.me is tested daily against common OAuth 2.0 client libraries to ensure compatibility. The tests are available in the [GW2Treasures/gw2.me-integration](https://github.com/GW2Treasures/gw2.me-integration) repository.

| Language | Library | Description |
| --- | --- | --- |
| .NET | [ASP.NET Core OAuth](https://learn.microsoft.com/dotnet/api/microsoft.aspnetcore.authentication.oauth) | Built-in authentication handler of ASP.NET Core. |
| .NET | [OpenIddict Client](https://documentation.openiddict.com/) | OpenID Connect client for ASP.NET Core. |
| Go | [golang.org/x/oauth2](https://pkg.go.dev/golang.org/x/oauth2) | Client package maintained by the Go team. |
| Java | [Spring Security OAuth2 Client](https://docs.spring.io/spring-security/reference/servlet/oauth2/client/index.html) | Login with Spring Security for Spring Boot applications. |
| JavaScript/TypeScript | [Auth.js](https://authjs.dev/) | Authentication for Next.js (NextAuth.js) and other web frameworks. |
| JavaScript/TypeScript | [Better Auth](https://better-auth.com/) | Authentication framework for TypeScript, using the Generic OAuth plugin. |
| JavaScript/TypeScript | [oauth4webapi](https://github.com/panva/oauth4webapi) | Low-level client for all JavaScript runtimes. |
| JavaScript/TypeScript | [openid-client](https://github.com/panva/openid-client) | OpenID Connect client for all JavaScript runtimes. |
| JavaScript/TypeScript | [passport-oauth2](https://www.passportjs.org/packages/passport-oauth2/) | Strategy for Passport (Express). |
| PHP | [league/oauth2-client](https://oauth2-client.thephpleague.com/) | Client library by The PHP League. |
| Python | [Authlib](https://authlib.org/) | OpenID Connect library, supporting Flask, Django and more. |
| Python | [Requests-OAuthlib](https://requests-oauthlib.readthedocs.io/) | Extension for the Requests HTTP library. |
| Ruby | [oauth2](https://github.com/ruby-oauth/oauth2) | Client library for Ruby. |
| Ruby | [omniauth-oauth2](https://github.com/omniauth/omniauth-oauth2) | Strategy for OmniAuth (Rails, Sinatra). |
| Rust | [oauth2](https://docs.rs/oauth2) | Strongly typed client library for Rust. |

If you are using a different library and run into problems, or want it to be tested as well, please open an issue or create a Pull Request in the [integration repository](https://github.com/GW2Treasures/gw2.me-integration).

## Example projects {#examples}

This is a list of small example projects in different languages or frameworks that can be used as reference when adding gw2.me to your own project.

| Language | Library | Description |
| --- | --- | --- |
| Java | [darthmaim/gw2.me-example-spring-boot](https://github.com/darthmaim/gw2.me-example-spring-boot) | Spring Boot project using Spring Security to integrate gw2.me. |

## Third-party Libraries {#third-party}

If you made your own client library to access gw2.me, please create a Pull Request or Issue in the [GitHub repository](https://github.com/GW2Treasures/gw2.me) to have it included on this page.

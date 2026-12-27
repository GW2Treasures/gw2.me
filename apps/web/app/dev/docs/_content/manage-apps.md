---
title: Manage Applications
description: Register and configure your application and its OAuth clients to start using gw2.me.
---

## Register your Application {#register}

The first step to getting an access token is to register your application.

1. You need to [Login](/login) to gw2.me.
2. Go to the page to [Create a new application](/dev/applications/create).
3. Enter the **name** of your application. The name must be unique and should tell the user what your application is about. The name is shown to the user when authorizing your Application and on their profile under [Authorized Applications](/applications).
4. Select the type of your application. See [Public vs. Confidential Applications](#public-confidential) for the differences. You cannot change this later.
5. Select a verified email as contact email. This email will not be shown to users and is only used for important notifications about your application.
6. Click **Create Application**.
7. You will get redirected to the **Edit Application** page. You can also get there by locating your app on the [Your Applications](/dev/applications) page and clicking **Manage**.
8. Note your **Client ID**. Client IDs are considered public and can be embedded in a web page's source.
9. If you have created a **Confidential** application, you will also need a **Client Secret**. Click **Generate Client Secret**. You must copy the secret and store it somewhere safe.

   > [!WARNING]
   > Treat client secrets as you would your password. You must keep it confidential and never expose it to users, even in an obscured form.

Your application is now registered.
Continue with the [Integration Guide](/dev/docs/integration-guide), or read how to [get an access token](/dev/docs/access-tokens).

## Application settings {#settings}

These are the general settings of each application that can be edited after registering.

| Setting | Description |
| --- | --- |
| Image | A image to easily identify the application. The image will be resized to 128x128 pixels and svgs will be rasterized. The image will always be shown next to the application name. |
| Name | The unique name of the application. Users will see the name when authorizing applications and in their list of authorized applications. |
| Description | A short description of the application. Currently only shown on the [Discover](/discover) page. |
| Contact Email | The contact email is used for important notifications about the application. This email is not shown to users. |
| Public | Public applications will be shown on the [Discover](/discover) page. |
| Public URL | The URL of the application. This is required for public applications. The URL will be shown on the [Discover](/discover) page. |
| Privacy Policy URL | Link to the privacy policy of the applications. This is shown to users when authorizing the application. |
| Terms of Service URL | Link to the terms of service of the applications. This is shown to users when authorizing the application. |

## OAuth2 Client Settings {#client}

These settings can be used to configure the OAuth2 client.

| Setting | Description |
| --- | --- |
| Type | The type of the OAuth2 client. This cannot be changed after creation. See [Public vs. Confidential Applications](#public-confidential) for the differences. |
| Client ID | The public identifier of the OAuth2 client. This is used to identify the client to the authorization server. |
| Client Secrets | The secrets used to authenticate the client to the authorization server. Only available for confidential clients. You can create multiple client secrets to allow for key rotation. Deleting a client secret instantly invalidates it. |
| Redirect URIs | List of allowed redirect URLs. The URLs have to be exact matches, including the port and path, only the port of loopback IPs (`127.0.0.1` and `[::1]`) can vary. Must use `https` (`http` is only allowed for loopback IPs, `localhost` and `*.localhost`) or a private-use scheme containing a period (for example `com.example.app:/callback`), and must not include a fragment. |

> [!WARNING]
> Treat client secrets as you would your password. You must keep it confidential and never expose it to users, even in an obscured form.

## Public vs. Confidential Applications {#public-confidential}

The [OAuth 2.0 specification](https://tools.ietf.org/html/rfc6749#section-2.1) classifies applications as either confidential or public clients. The main difference is whether your application is able to hold secrets securely. You will need to select the type of application when registering a new application.

**Confidential applications** can hold credentials in a secure way without exposing them to unauthorized parties. They require a trusted backend server to store the secret(s).

Confidential applications can use a Refresh Token to get a new access tokens after they expire.

**Public applications** cannot hold secrets securely.

Public applications only receive a Refresh Token if they use [DPoP](/dev/docs/access-tokens#dpop). Otherwise they have to send the user through the authorization flow again, which usually [does not require any user interaction](/dev/docs/refresh-tokens#public-applications). They are also required to use PKCE during the authorization flow.

These are examples for public applications:

- Native or mobile applications
- JavaScript-based client-side web application (such as a single-page app)

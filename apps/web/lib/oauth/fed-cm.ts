/**
 * Stored as `redirectUri` on authorization codes issued through FedCM.
 *
 * FedCM has no redirect_uri, so the token endpoint skips the redirect_uri check for codes with this marker.
 * Apps can send this value as redirect_uri, but any other value is accepted too.
 * Every other code has to store its redirect_uri, so a code without a redirectUri is rejected.
 * The marker is not an absolute URL, so it can never match the redirect_uri of an OAuth2 request.
 */
export const FEDCM_REDIRECT_URI_MARKER = 'fed-cm';

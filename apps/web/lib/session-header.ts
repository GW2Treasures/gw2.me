/**
 * Request header the proxy uses to pass the session JWT (verified or just refreshed) to the app.
 * The proxy always removes this header from incoming requests, and `getSession()` verifies the JWT again,
 * so a forged header is useless even if the proxy didn't run for a request.
 */
export const SessionHeaderName = 'x-gw2me-session';

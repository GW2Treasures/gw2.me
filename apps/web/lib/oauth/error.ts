export enum OAuth2ErrorCode {
  access_denied = 'access_denied',
  invalid_client = 'invalid_client',
  invalid_grant = 'invalid_grant',
  invalid_request = 'invalid_request',
  invalid_scope = 'invalid_scope',
  server_error = 'server_error',
  temporarily_unavailable = 'temporarily_unavailable',
  unauthorized_client = 'unauthorized_client',
  unsupported_grant_type = 'unsupported_grant_type',
  unsupported_response_type = 'unsupported_response_type',

  // RFC 6750 §3.1
  invalid_token = 'invalid_token',
  insufficient_scope = 'insufficient_scope',

  invalid_dpop_proof = 'invalid_dpop_proof',
  use_dpop_nonce = 'use_dpop_nonce',
}

export interface OAuth2ErrorDetails {
  description?: string,
  httpStatus?: number,
}

export class OAuth2Error extends Error {
  public description?: string;
  public httpStatus?: number;

  constructor(public code: OAuth2ErrorCode, { description, httpStatus, ...options }: OAuth2ErrorDetails & ErrorOptions = {}) {
    super(code + (description ? ` (${description})` : ''), options);

    this.description = description;
    this.httpStatus = httpStatus;

    Object.setPrototypeOf(this, OAuth2Error.prototype);
  }
}

export interface OAuth2AuthorizationErrorDetails extends OAuth2ErrorDetails {
  /** Only include the challenge for this scheme in `WWW-Authenticate`, both are included if not set */
  schema?: 'Bearer' | 'DPoP',
  /** The scopes required to access the resource, included in the challenge for `insufficient_scope` */
  scope?: string,
}

/**
 * Error of a protected resource request (RFC 6750 §3, RFC 9449 §7.1).
 * The response includes a `WWW-Authenticate` challenge.
 */
export class OAuth2AuthorizationError extends OAuth2Error {
  public schema?: 'Bearer' | 'DPoP';
  public scope?: string;

  constructor(public code: OAuth2ErrorCode, { schema, scope, ...details }: OAuth2AuthorizationErrorDetails & ErrorOptions = {}) {
    super(code, details);

    this.schema = schema;
    this.scope = scope;

    Object.setPrototypeOf(this, OAuth2AuthorizationError.prototype);
  }
}

/**
 * The request to a protected resource did not include any credentials.
 * RFC 6750 §3.1: the challenge SHOULD NOT include an error code in this case.
 */
export class OAuth2MissingAuthorizationError extends Error {
  constructor() {
    super('Missing authorization');
    Object.setPrototypeOf(this, OAuth2MissingAuthorizationError.prototype);
  }
}

/**
 * Returns the HTTP status to use for an OAuth2 error response.
 * An explicit `httpStatus` on the error takes precedence.
 *
 * @see https://datatracker.ietf.org/doc/html/rfc6749#section-5.2
 */
export function getOAuth2ErrorStatus(error: OAuth2Error): number {
  if(error.httpStatus !== undefined) {
    return error.httpStatus;
  }

  switch(error.code) {
    case OAuth2ErrorCode.invalid_client:
    case OAuth2ErrorCode.invalid_token:
      return 401;
    case OAuth2ErrorCode.insufficient_scope: return 403;
    case OAuth2ErrorCode.server_error: return 500;
    case OAuth2ErrorCode.temporarily_unavailable: return 503;
    default: return 400;
  }
}

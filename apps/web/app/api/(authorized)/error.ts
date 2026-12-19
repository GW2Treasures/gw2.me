export enum ApiErrorCode {
  /** The request is malformed or has invalid parameters */
  invalid_request = 'invalid_request',
  /** The requested resource does not exist or is not accessible with this authorization */
  not_found = 'not_found',
  /** The Guild Wars 2 API returned an error */
  gw2_api_error = 'gw2_api_error',
}

const defaultStatus: Record<ApiErrorCode, number> = {
  [ApiErrorCode.invalid_request]: 400,
  [ApiErrorCode.not_found]: 404,
  [ApiErrorCode.gw2_api_error]: 502,
};

/**
 * Error of a gw2.me API endpoint (not related to authorization).
 * Returned as `{ error, error_description }` like OAuth2 errors.
 */
export class ApiError extends Error {
  public httpStatus: number;

  constructor(public code: ApiErrorCode, public description: string, { httpStatus, ...options }: { httpStatus?: number } & ErrorOptions = {}) {
    super(`${code} (${description})`, options);

    this.httpStatus = httpStatus ?? defaultStatus[code];

    Object.setPrototypeOf(this, ApiError.prototype);
  }
}

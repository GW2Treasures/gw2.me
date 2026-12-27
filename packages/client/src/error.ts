export interface Gw2MeErrorOptions extends ErrorOptions {
  error?: string,
  status?: number,
}

export class Gw2MeError extends Error {
  /** The error code returned by gw2.me, for example `invalid_grant` or `not_found` */
  public error?: string;

  /** The HTTP status of the response, only set if gw2.me returned an error response */
  public status?: number;

  constructor(message?: string, { error, status, ...options }: Gw2MeErrorOptions = {}) {
    super(message, options);

    this.error = error;
    this.status = status;
  }
}

export class Gw2MeOAuthError extends Gw2MeError {
  constructor(
    public override error: string,
    public error_description?: string,
    public error_uri?: string
  ) {
    super(
      `Received ${error}` +
      (error_description ? `: ${error_description}` : '') +
      (error_uri ? ` (${error_uri})` : ''),
      { error }
    );
  }
}

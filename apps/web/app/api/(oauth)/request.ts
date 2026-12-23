import { corsHeaders } from '@/lib/cors-header';
import { assert, tryOrFail } from '@/lib/oauth/assert';
import { getOAuth2ErrorStatus, OAuth2Error, OAuth2ErrorCode } from '@/lib/oauth/error';
import { NextRequest, NextResponse } from 'next/server';
import { getRequestAuthorization, RequestAuthorization } from './auth';
import { getUrlFromRequest } from '@/lib/url';
import { MIMEType } from 'node:util';

export interface OAuth2RequestHandlerProps {
  headers: Headers,
  params: Record<string, string | undefined>,
  requestAuthorization: RequestAuthorization,
  url: URL,
}

/** Return from an OAuth2 request handler to respond with a status other than 200 */
export class OAuth2Response<T> {
  constructor(readonly body: T, readonly status = 200) {}
}

export function handleRequest<T>(handler: (props: OAuth2RequestHandlerProps) => T | OAuth2Response<T> | Promise<T | OAuth2Response<T>>) {
  return async (request: NextRequest) => {
    try {
      // ensure request is using application/x-www-form-urlencoded
      tryOrFail(() => {
        const mimetype = new MIMEType(request.headers.get('Content-Type') ?? '');
        assert(mimetype.essence === 'application/x-www-form-urlencoded', OAuth2ErrorCode.invalid_request, 'Only application/x-www-form-urlencoded requests are supported.');
      }, OAuth2ErrorCode.invalid_request, 'Could not parse Content-Type');

      // get form data and convert to object
      const params = await request.formData().catch(() => {
        throw new OAuth2Error(OAuth2ErrorCode.invalid_request, { description: 'Could not parse request body' });
      });

      // parameters without a value must be treated as if they were omitted (RFC 6749 §3.2)
      const parsedParams = Object.fromEntries(Array.from(params.entries()).filter(([, value]) => typeof value === 'string' && value !== '')) as Record<string, string | undefined>;

      // authorize client
      const requestAuthorization = await getRequestAuthorization(request.headers, parsedParams);

      // ensure client_id is set in params
      if(!parsedParams.client_id) {
        parsedParams.client_id = requestAuthorization.client.id;
      }

      const url = await getUrlFromRequest(request);

      // handle request
      const result = await handler({
        headers: request.headers,
        params: parsedParams,
        requestAuthorization,
        url
      });

      // return response as JSON
      const { body, status } = result instanceof OAuth2Response ? result : new OAuth2Response(result);
      return NextResponse.json(body, { status, headers: responseHeaders(request) });
    } catch (error) {
      console.error(error);

      if(error instanceof OAuth2Error) {
        return NextResponse.json(
          { error: error.code, error_description: error.description },
          { status: getStatus(error, request), headers: { ...responseHeaders(request), ...errorHeaders(error, request) }}
        );
      }

      return NextResponse.json(
        { error: OAuth2ErrorCode.server_error, error_description: 'Internal server error' },
        { status: 500, headers: responseHeaders(request) }
      );
    }
  };
}

export function handleOptionsRequest() {
  return (request: Request) => {
    return new NextResponse(null, {
      headers: corsHeaders(request)
    });
  };
}

/**
 * RFC 6749 §5.2: `invalid_client` MUST use 401 if the client tried to authenticate using the `Authorization` header.
 * Otherwise 400 is used, unless the error sets `httpStatus` (for example confidential clients without credentials).
 * This avoids sending a `Basic` challenge to clients that don't use HTTP authentication (like public clients in browsers).
 */
function getStatus(error: OAuth2Error, request: NextRequest): number {
  if(error.code === OAuth2ErrorCode.invalid_client && error.httpStatus === undefined) {
    return request.headers.has('Authorization') ? 401 : 400;
  }

  return getOAuth2ErrorStatus(error);
}

/** A 401 response always has to include `WWW-Authenticate` (RFC 9110 §15.5.2) */
function errorHeaders(error: OAuth2Error, request: NextRequest): Record<string, string> {
  return getStatus(error, request) === 401
    ? { 'WWW-Authenticate': 'Basic realm="gw2.me", charset="UTF-8"' }
    : {};
}

/** Include CORS headers and `Cache-Control: no-store` */
function responseHeaders(request: NextRequest) {
  return {
    ...corsHeaders(request),
    'Cache-Control': 'no-store'
  };
}

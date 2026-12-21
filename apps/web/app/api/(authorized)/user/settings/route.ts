import { database } from '@/lib/database';
import { Scope } from '@gw2me/client';
import { NextRequest, NextResponse } from 'next/server';
import { getApplicationGrantByAuthorization, OptionsHandler, withAuthorization } from '../../auth';
import { Authorization } from '@gw2me/database';
import { MIMEType } from 'node:util';
import { ApiError, ApiErrorCode } from '../../api-error';

export const POST = withAuthorization([Scope.Identify])(
  async (authorization: Authorization, request: NextRequest) => {
    // make sure body is json
    if(!isJsonContentType(request.headers.get('content-type'))) {
      throw new ApiError(ApiErrorCode.invalid_request, 'Expected `Content-Type: application/json`');
    }

    // get settings from request body
    let settings;
    try {
      settings = await request.json();
    } catch {
      throw new ApiError(ApiErrorCode.invalid_request, 'Invalid JSON');
    }

    // make sure settings is an object
    if(typeof settings !== 'object' || settings === null || Array.isArray(settings)) {
      throw new ApiError(ApiErrorCode.invalid_request, 'Only JSON objects are supported');
    }

    // make sure settings are below 10kb
    if(JSON.stringify(settings).length > 10240) {
      throw new ApiError(ApiErrorCode.invalid_request, 'Max size for settings is 10kb');
    }

    // get application grant
    const grant = await getApplicationGrantByAuthorization(authorization);

    if(!grant) {
      throw new ApiError(ApiErrorCode.not_found, 'Application grant not found');
    }

    const db = await database();
    // update settings
    await db.applicationUserSettings.upsert({
      where: { applicationGrantId: grant.id },
      create: {
        applicationGrantId: grant.id,
        settings
      },
      update: {
        settings
      }
    });

    // return no content
    return new NextResponse(null, { status: 204 });
  }
);

export const OPTIONS = OptionsHandler;

/** Accepts `application/json` with optional parameters (for example `charset=utf-8`) */
function isJsonContentType(contentType: string | null): boolean {
  try {
    return new MIMEType(contentType ?? '').essence === 'application/json';
  } catch {
    return false;
  }
}

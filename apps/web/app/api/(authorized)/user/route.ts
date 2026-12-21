import { database } from '@/lib/database';
import { Scope, UserResponse } from '@gw2me/client';
import { NextResponse } from 'next/server';
import { OptionsHandler, withAuthorization } from '../auth';
import { Authorization } from '@gw2me/database';
import { ApiError, ApiErrorCode } from '../api-error';

export const GET = withAuthorization([Scope.Identify])(
  async (authorization: Authorization) => {
    const db = await database();
    const user = await db.user.findUnique({
      where: { id: authorization.userId },
      select: { id: true, name: true }
    });

    if(!user) {
      throw new ApiError(ApiErrorCode.not_found, 'User not found');
    }

    // load email and settings
    const grant = await db.applicationGrant.findUnique({
      where: { userId_applicationId: { userId: authorization.userId, applicationId: authorization.applicationId }},
      select: { email: authorization.scope.includes(Scope.Email), settings: true }
    });

    if(!grant) {
      throw new ApiError(ApiErrorCode.not_found, 'Application grant not found');
    }

    const { email, settings } = grant;

    const response: UserResponse = {
      sub: user.id,
      user: {
        id: user.id,
        name: user.name,
        email: email?.email,
        emailVerified: email?.verified,
      },
      settings: settings?.settings ?? undefined
    };

    return NextResponse.json(response);
  }
);

export const OPTIONS = OptionsHandler;

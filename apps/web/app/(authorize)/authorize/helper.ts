import { AuthorizationRequestType, Prisma } from '@gw2me/database';
import { AuthorizationRequestData, AuthorizationRequest } from './types';
import { database } from '@/lib/database';
import { expiresAt } from '@/lib/date';
import { notExpired } from '@/lib/db/helper';
import { getSession } from '@/lib/session';

export const AuthorizationRequestExpiration: Record<AuthorizationRequestType, number> = {
  [AuthorizationRequestType.OAuth2]: 60 * 60, // 1 hour
  [AuthorizationRequestType.OAuth2_PAR]: 60, // 1 minute
  [AuthorizationRequestType.FedCM]: 60 * 60, // 1 hour
};

export async function createAuthorizationRequest<T extends AuthorizationRequestType>(type: T, data: AuthorizationRequestData<T>): Promise<AuthorizationRequest> {
  const db = await database();
  // TODO: verify???

  const authorizationRequest = await db.authorizationRequest.create({
    data: {
      state: type === AuthorizationRequestType.OAuth2_PAR ? 'Pushed' : 'Pending',
      data: data as unknown as Prisma.JsonObject,
      type,
      clientId: data.client_id,
      expiresAt: expiresAt(AuthorizationRequestExpiration[type]),
      userId: await getOptionalUserId(),
    }
  });

  return authorizationRequest as AuthorizationRequest;
}

export async function cancelAuthorizationRequest(id: string) {
  const db = await database();
  const canceled = await db.authorizationRequest.update({
    where: { id, state: { in: ['Pending', 'Pushed'] }, ...notExpired() },
    data: {
      state: 'Canceled',
      userId: await getOptionalUserId(),
    },
  });

  if(!canceled) {
    throw new Error('Authorization request could not be canceled.');
  }

  return canceled as AuthorizationRequest;
}

async function getOptionalUserId() {
  const session = await getSession();
  return session?.userId;
}

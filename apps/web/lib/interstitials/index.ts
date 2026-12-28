import 'server-only';
import { InterstitialType, type UserInterstitial } from '@gw2me/database';
import { database } from '../database';

/** How long "Not now" hides an interstitial */
export const SKIP_DAYS = 7;

export interface PendingInterstitialOptions {
  /** Ignore interstitials the user can skip */
  blockingOnly?: boolean,
}

/** Get the interstitial that has to be shown to the user next. Blocking interstitials are shown first, then they are ordered by type (in the order of the enum). */
export async function getPendingInterstitial(userId: string, { blockingOnly = false }: PendingInterstitialOptions = {}): Promise<UserInterstitial | undefined> {
  const db = await database();

  const interstitial = await db.userInterstitial.findFirst({
    where: {
      userId,
      // only load known types, because the db can already contain newer types during a deploy
      type: { in: Object.values(InterstitialType) },
      OR: [
        { blocking: true },
        ...(blockingOnly ? [] : [
          { hiddenUntil: null },
          { hiddenUntil: { lte: new Date() }},
        ])
      ],
    },
    orderBy: [{ blocking: 'desc' }, { type: 'asc' }, { createdAt: 'asc' }],
  });

  return interstitial ?? undefined;
}

/** Hides an interstitial for `SKIP_DAYS`. Does nothing if it is blocking or belongs to another user. */
export async function skipInterstitial(userId: string, id: string): Promise<void> {
  const db = await database();

  await db.userInterstitial.updateMany({
    where: { id, userId, blocking: false },
    data: { hiddenUntil: new Date(Date.now() + SKIP_DAYS * 24 * 60 * 60 * 1000) }
  });
}

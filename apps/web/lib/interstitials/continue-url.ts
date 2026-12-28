// This file is also used in client components

import { getSafeReturnTo } from '../return-to';

/**
 * Get the URL to redirect to after a login: `/continue` shows pending interstitials before it redirects to `returnTo`.
 * `/authorize/<id>` is returned as is, because it shows interstitials itself.
 *
 * Only same-origin paths are used as `returnTo` (prevents open redirects).
 */
export function getContinueUrl(returnTo?: string): string {
  const safeReturnTo = getSafeReturnTo(returnTo);

  if(!safeReturnTo) {
    return '/continue';
  }

  if(/^\/authorize\/[^/?#]+$/.test(safeReturnTo)) {
    return safeReturnTo;
  }

  return `/continue?returnTo=${encodeURIComponent(safeReturnTo)}`;
}

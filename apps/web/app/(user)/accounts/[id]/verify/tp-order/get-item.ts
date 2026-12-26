import { fetchGw2Api } from '@/lib/gw2-api-request';
import { cacheLife } from 'next/cache';
import { runtimeCached } from '@/lib/runtime-cached';

// get item from gw2 api to display for challenge
// TODO: in the future we need to load all languages to show item in correct language.
//       maybe replace this with a gw2treasures.com endpoint to load just icon and names in a single request.
export const getItem = runtimeCached(async function getItem(itemId: number) {
  'use cache';
  cacheLife({ revalidate: 600 });

  return await fetchGw2Api(`/v2/items/${itemId}`, { language: 'en' });
});

import { searchParamsToURLSearchParams, type SearchParams } from '@/lib/next';

/** Postgres and Prisma can't handle arbitrarily large offsets */
const MAX_PAGE = 1_000_000;

/** Get the page number (starting at 1), invalid values fall back to the first page */
export function parsePage(searchParams: SearchParams): number {
  const page = Number(searchParamsToURLSearchParams(searchParams).get('page'));

  return Number.isInteger(page) && page >= 1 && page <= MAX_PAGE ? page : 1;
}

/** Get the search term, empty if there is none */
export function parseSearch(searchParams: SearchParams): string {
  return searchParamsToURLSearchParams(searchParams).get('search')?.trim() ?? '';
}

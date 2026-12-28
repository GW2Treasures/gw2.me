import { describe, expect, it } from 'vitest';
import { parsePage, parseSearch } from './list-params';

describe('parsePage', () => {
  it('parses valid pages', () => {
    expect(parsePage({ page: '3' })).toBe(3);
  });

  it.each([undefined, '0', '-1', '1.5', 'abc', '', '1e99'])('ignores invalid page %j', (page) => {
    expect(parsePage({ page })).toBe(1);
  });
});

describe('parseSearch', () => {
  it('trims the search', () => {
    expect(parseSearch({ search: ' foo ' })).toBe('foo');
  });

  it('defaults to an empty search', () => {
    expect(parseSearch({})).toBe('');
  });
});

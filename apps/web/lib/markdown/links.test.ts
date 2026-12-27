import { describe, expect, it } from 'vitest';
import { makeLinksAbsolute } from './links';

const transform = (markdown: string) => makeLinksAbsolute(markdown, new URL('https://gw2.me'), ['scopes', 'access-tokens']);

describe('makeLinksAbsolute', () => {
  it('links to the markdown version of docs', () => {
    expect(transform('[Docs](/dev/docs), [Support](/dev/docs#support)')).toBe('[Docs](https://gw2.me/dev/docs.md), [Support](https://gw2.me/dev/docs.md#support)');
    expect(transform('[`identify` scope](/dev/docs/scopes)')).toBe('[`identify` scope](https://gw2.me/dev/docs/scopes.md)');
    expect(transform('[PKCE](/dev/docs/access-tokens#pkce)')).toBe('[PKCE](https://gw2.me/dev/docs/access-tokens.md#pkce)');
  });

  it('only adds the origin to other links and images', () => {
    expect(transform('[Login](/login)')).toBe('[Login](https://gw2.me/login)');
    expect(transform('![Alt](/dev/docs/branding/a.png)')).toBe('![Alt](https://gw2.me/dev/docs/branding/a.png)');
    expect(transform('[Unknown](/dev/docs/unknown)')).toBe('[Unknown](https://gw2.me/dev/docs/unknown)');
  });

  it('does not modify absolute links and headings', () => {
    const markdown = '## PAR {#par}\n\n[PAR](#par) and [RFC](https://example.com/dev/docs/scopes)';
    expect(transform(markdown)).toBe(markdown);
  });

  it('does not modify code', () => {
    const markdown = '`[a](/login)`\n\n```md\n[a](/login)\n`\n```\n\n';
    expect(transform(`${markdown}[a](/login)`)).toBe(`${markdown}[a](https://gw2.me/login)`);
  });
});

/** Matches code (which is not modified) or the start of a link/image to a path: `](/path` */
const codeOrLinkPattern = /```[\s\S]*?```|`[^`\n]*`|\]\((\/[^)\s]*)/g;

/**
 * Makes links to paths (`/login`) in raw markdown absolute, so they still work if the markdown is copied.
 * Links to docs use the markdown version of the doc. Links to headings on the same page (`#id`) are not modified.
 */
export function makeLinksAbsolute(markdown: string, baseUrl: URL, docSlugs: string[]): string {
  const docs = new Set(['/dev/docs', ...docSlugs.map((slug) => `/dev/docs/${slug}`)]);

  return markdown.replace(codeOrLinkPattern, (match, path?: string) => {
    if(!path) {
      return match;
    }

    const url = new URL(path, baseUrl);

    if(docs.has(url.pathname)) {
      url.pathname += '.md';
    }

    return `](${url}`;
  });
}

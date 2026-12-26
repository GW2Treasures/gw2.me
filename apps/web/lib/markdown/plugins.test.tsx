import { evaluate } from '@mdx-js/mdx';
import { renderToStaticMarkup } from 'react-dom/server';
import * as runtime from 'react/jsx-runtime';
import { describe, expect, it } from 'vitest';
import { rehypePlugins, remarkPlugins } from './plugins';

async function compile(markdown: string) {
  const { default: Content, metadata } = await evaluate(markdown, { ...runtime, format: 'md', remarkPlugins, rehypePlugins });

  return { html: renderToStaticMarkup(<Content/>), metadata };
}

describe('markdown plugins', () => {
  it('exports the frontmatter as metadata', async () => {
    const { html, metadata } = await compile('---\ntitle: Title\ndescription: Text\n---\n\nContent');

    expect(metadata).toStrictEqual({ title: 'Title', description: 'Text' });
    expect(html).toBe('<p>Content</p>');
  });

  it('sets heading ids', async () => {
    const { html } = await compile('## Some `code` heading (PAR) {#par}');

    expect(html).toBe('<h2 id="par">Some <code>code</code> heading (PAR)</h2>');
  });

  it('fails for headings without id', async () => {
    await expect(compile('## Heading')).rejects.toThrow('Headings need an explicit id');
  });

  it('transforms alerts to notices', async () => {
    expect((await compile('> [!WARNING]\n> Keep it **secret**')).html).toBe('<notice type="warning">Keep it <strong>secret</strong></notice>');
    expect((await compile('> [!NOTE]\n>\n> Text')).html).toBe('<notice type="info">Text</notice>');
  });

  it('fails for unknown alerts', async () => {
    await expect(compile('> [!UNKNOWN]\n> Text')).rejects.toThrow('Unknown notice type UNKNOWN');
  });

  it('keeps regular quotes', async () => {
    expect((await compile('> Text')).html).toBe('<blockquote>\n<p>Text</p>\n</blockquote>');
  });

  it('transforms fenced code', async () => {
    expect((await compile('```url highlight=a,b\nhttps://example.com\n```')).html).toBe('<codeblock language="url" highlight="a,b" code="https://example.com"></codeblock>');
    expect((await compile('```\na\n\nb\n```')).html).toBe('<codeblock code="a\n\nb"></codeblock>');
  });

  it('only unwraps single paragraphs in lists', async () => {
    const { html } = await compile('- a\n\n- b\n\n  c');

    expect(html).toBe('<ul>\n<li>a</li>\n<li>\n<p>b</p>\n<p>c</p>\n</li>\n</ul>');
  });

  it('marks type columns', async () => {
    const { default: Content } = await evaluate('| Name | Type |\n|---|---|\n| `a` | `b \\| c` |', { ...runtime, format: 'md', remarkPlugins, rehypePlugins });
    const html = renderToStaticMarkup(
      <Content components={{
        th: ({ children, small }: { children?: React.ReactNode, small?: boolean }) => <th data-small={small}>{children}</th>,
        code: ({ children, borderless }: { children?: React.ReactNode, borderless?: boolean }) => <code data-borderless={borderless}>{children}</code>,
      }}/>
    );

    expect(html).toContain('<th>Name</th><th data-small="true">Type</th>');
    expect(html).toContain('<td><code>a</code></td><td><code data-borderless="true">b | c</code></td>');
  });

  it('uses row headers for language columns', async () => {
    const { html } = await compile('| Language | Library |\n|---|---|\n| Go | a |');

    expect(html).toContain('<th>Go</th><td>a</td>');
  });
});

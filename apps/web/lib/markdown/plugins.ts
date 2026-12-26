import type { Element, Root as HastRoot } from 'hast';
import type { Root as MdastRoot } from 'mdast';
import remarkFrontmatter from 'remark-frontmatter';
import remarkGfm from 'remark-gfm';
import remarkMdxFrontmatter from 'remark-mdx-frontmatter';
import { SKIP, visit } from 'unist-util-visit';

/** The part of `VFile` used by the plugins */
interface File {
  /** Throws an error with the position of the node, which fails the build */
  fail(message: string, node?: object): never,
}

/** Notice types by GitHub alert type */
const noticeTypes: Partial<Record<string, string>> = {
  NOTE: 'info',
  WARNING: 'warning',
  CAUTION: 'error',
};

/** Sets the id of headings: `## Heading {#id}`. The id is required, so links don't break when the text of a heading changes. */
export function remarkHeadingId() {
  return (tree: MdastRoot, file: File) => visit(tree, 'heading', (heading) => {
    const text = heading.children.at(-1);
    const match = text?.type === 'text' ? text.value.match(/\s*\{#([\w-]+)\}$/) : undefined;

    if(text?.type !== 'text' || !match) {
      file.fail('Headings need an explicit id: `## Heading {#id}`', heading);
    }

    text.value = text.value.slice(0, match.index);
    heading.data = { ...heading.data, hProperties: { id: match[1] }};
  });
}

/** Transforms GitHub alerts (`> [!WARNING]`) to `<notice type="warning">` */
export function remarkNotice() {
  return (tree: MdastRoot, file: File) => visit(tree, 'blockquote', (blockquote) => {
    const paragraph = blockquote.children[0];
    const text = paragraph?.type === 'paragraph' ? paragraph.children[0] : undefined;
    const match = text?.type === 'text' ? text.value.match(/^\[!(\w+)\](?:\n|$)/) : undefined;

    if(paragraph?.type !== 'paragraph' || text?.type !== 'text' || !match) {
      return;
    }

    const type = noticeTypes[match[1]];

    if(!type) {
      file.fail(`Unknown notice type ${match[1]}, use one of ${Object.keys(noticeTypes).join(', ')}`, blockquote);
    }

    text.value = text.value.slice(match[0].length);

    // the content starts in a new paragraph
    if(text.value === '' && paragraph.children.length === 1) {
      blockquote.children.shift();
    }

    blockquote.data = { ...blockquote.data, hName: 'notice', hProperties: { type }};
  });
}

/** Transforms fenced code (` ```url highlight=code `) to `<codeblock language="url" highlight="code" code="…">` */
export function rehypeCodeBlock() {
  return (tree: HastRoot) => visit(tree, 'element', (pre) => {
    const code = pre.children[0];

    if(pre.tagName !== 'pre' || code?.type !== 'element' || code.tagName !== 'code') {
      return;
    }

    const className = Array.isArray(code.properties.className) ? code.properties.className : [];
    const language = className.map(String).find((name) => name.startsWith('language-'))?.slice('language-'.length);
    const highlight = code.data?.meta?.match(/(?:^|\s)highlight=(\S+)/)?.[1];

    pre.tagName = 'codeblock';
    pre.properties = { language, highlight, code: getText(code).replace(/\n$/, '') };
    pre.children = [];

    return SKIP;
  });
}

/** Removes the paragraph (and its margin) around the content of list items and notices with a single paragraph */
export function rehypeUnwrapParagraph() {
  return (tree: HastRoot) => visit(tree, 'element', (element) => {
    if(element.tagName !== 'li' && element.tagName !== 'notice') {
      return;
    }

    // ignore line breaks
    const [child, ...rest] = element.children.filter((node) => node.type !== 'text' || node.value.trim() !== '');

    if(child?.type === 'element' && child.tagName === 'p' && rest.length === 0) {
      element.children = child.children;
    }
  });
}

/** Applies special styles to columns of tables, depending on the text of the header */
export function rehypeTableColumns() {
  return (tree: HastRoot) => visit(tree, 'element', (table) => {
    if(table.tagName !== 'table') {
      return;
    }

    const rows: Element[][] = [];
    visit(table, 'element', (row) => {
      if(row.tagName === 'tr') {
        rows.push(row.children.filter((cell) => cell.type === 'element'));
      }
    });

    const [headers, ...body] = rows;

    headers.forEach((header, column) => {
      const cells = body.map((row) => row[column]);

      switch(getText(header)) {
        // small column, code has no border
        case 'Type':
          header.properties.small = true;
          setCodeProperty(cells, 'borderless');
          break;

        // small column with row headers
        case 'Language':
          header.properties.small = true;
          cells.forEach((cell) => { cell.tagName = 'th'; });
          break;
      }
    });
  });
}

function setCodeProperty(cells: Element[], property: string) {
  for(const cell of cells) {
    visit(cell, 'element', (code) => {
      if(code.tagName === 'code') {
        code.properties[property] = true;
      }
    });
  }
}

function getText(element: Element): string {
  let text = '';
  visit(element, 'text', ({ value }) => { text += value; });
  return text;
}

export const remarkPlugins = [
  remarkGfm,
  remarkFrontmatter,
  // exports the frontmatter as `metadata`
  [remarkMdxFrontmatter, { name: 'metadata' }] as [typeof remarkMdxFrontmatter, { name: string }],
  remarkHeadingId,
  remarkNotice,
];

export const rehypePlugins = [
  rehypeCodeBlock,
  rehypeUnwrapParagraph,
  rehypeTableColumns,
];

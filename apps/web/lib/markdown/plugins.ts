import type { Element, ElementContent, Root as HastRoot } from 'hast';
import type { Root as MdastRoot } from 'mdast';
import type {} from 'mdast-util-directive';
import { join } from 'node:path';
import remarkDirective from 'remark-directive';
import remarkFrontmatter from 'remark-frontmatter';
import remarkGfm from 'remark-gfm';
import remarkMdxFrontmatter from 'remark-mdx-frontmatter';
import sharp from 'sharp';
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

/** Elements by directive name (`:::do` or `::logo{icon="gw2me"}`), attributes are passed as props */
const directives: Partial<Record<string, { name: string, props?: Record<string, string> }>> = {
  logos: { name: 'logos' },
  logo: { name: 'logo' },
  examples: { name: 'examples' },
  do: { name: 'example', props: { type: 'do' }},
  dont: { name: 'example', props: { type: 'dont' }},
  guide: { name: 'guide' },
};

/** Transforms directives to elements */
export function remarkDirectiveElements() {
  return (tree: MdastRoot, file: File) => visit(tree, (node, index, parent) => {
    // text like `gw2:account` or `12:30` is parsed as directive, change it back to text
    if(node.type === 'textDirective' && node.children.length === 0 && Object.keys(node.attributes ?? {}).length === 0) {
      parent!.children[index!] = { type: 'text', value: `:${node.name}` };
      return;
    }

    if(node.type !== 'containerDirective' && node.type !== 'leafDirective' && node.type !== 'textDirective') {
      return;
    }

    const element = node.type !== 'textDirective' ? directives[node.name] : undefined;

    if(!element) {
      file.fail(`Unknown directive "${node.name}"`, node);
    }

    node.data = { ...node.data, hName: element.name, hProperties: { ...node.attributes, ...element.props }};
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

/** Removes the paragraph (and its margin) around images, and around the content of list items and notices with a single paragraph */
export function rehypeUnwrapParagraph() {
  return (tree: HastRoot) => visit(tree, 'element', (element) => {
    element.children = element.children.map((node) => isImageParagraph(node) ? node.children[0] : node);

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

        // code has a copy button
        case 'URL':
          setCodeProperty(cells, 'copy');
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

/** Sets the size of images in `public`, which are provided in 2x resolution */
export function rehypeImageSize() {
  return async (tree: HastRoot) => {
    const images: Element[] = [];
    visit(tree, 'element', (element) => {
      if(element.tagName === 'img') {
        images.push(element);
      }
    });

    await Promise.all(images.map(async (image) => {
      const { width, height } = await sharp(join(process.cwd(), 'public', String(image.properties.src))).metadata();
      image.properties.width = width / 2;
      image.properties.height = height / 2;
    }));
  };
}

function isImageParagraph(node: ElementContent): node is Element {
  return node.type === 'element' && node.tagName === 'p' && node.children.length === 1
    && node.children[0].type === 'element' && node.children[0].tagName === 'img';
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
  remarkDirective,
  remarkFrontmatter,
  // exports the frontmatter as `metadata`
  [remarkMdxFrontmatter, { name: 'metadata' }] as [typeof remarkMdxFrontmatter, { name: string }],
  remarkHeadingId,
  remarkNotice,
  remarkDirectiveElements,
];

export const rehypePlugins = [
  rehypeCodeBlock,
  rehypeUnwrapParagraph,
  rehypeTableColumns,
  rehypeImageSize,
];

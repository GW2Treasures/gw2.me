import { BrandingExample, BrandingExamples, BrandingLogo, BrandingLogos } from '@/components/Docs/Branding';
import { IntegrationGuideBanner } from '@/components/Docs/IntegrationGuideBanner';
import { Code } from '@/components/Layout/Code';
import { Highlight } from '@/components/Layout/Highlight';
import { HighlightUrl } from '@/components/Layout/HighlightUrl';
import { Steps } from '@/components/Steps/Steps';
import { LinkButton } from '@gw2treasures/ui/components/Form/Button';
import { CopyButton } from '@gw2treasures/ui/components/Form/Buttons/CopyButton';
import { Headline } from '@gw2treasures/ui/components/Headline/Headline';
import { FlexRow } from '@gw2treasures/ui/components/Layout/FlexRow';
import { List } from '@gw2treasures/ui/components/Layout/List';
import { ExternalLink } from '@gw2treasures/ui/components/Link/ExternalLink';
import { Notice, type NoticeProps } from '@gw2treasures/ui/components/Notice/Notice';
import { Table } from '@gw2treasures/ui/components/Table/Table';
import type { MDXComponents } from 'mdx/types';
import Link from 'next/link';
import { Children, type FC, Fragment, isValidElement, type ReactNode } from 'react';

interface ChildrenProps {
  children?: ReactNode,
}

/** Fenced code, see `rehypeCodeBlock` */
interface CodeBlockProps {
  code: string,
  language?: string,

  /** Comma-separated query parameters to highlight (only for `url`) */
  highlight?: string,
}

const CodeBlock: FC<CodeBlockProps> = ({ code, language, highlight }) => {
  if(language === 'url') {
    return <HighlightUrl url={code} highlight={highlight?.split(',')}/>;
  }

  return <Code>{language ? <Highlight code={code} language={language}/> : code}</Code>;
};

interface InlineCodeProps {
  children?: string,

  // set by `rehypeTableColumns`
  borderless?: boolean,
  copy?: boolean,
}

const InlineCode: FC<InlineCodeProps> = ({ children = '', borderless, copy }) => {
  const code = <Code inline borderless={borderless}>{children}</Code>;

  return copy ? <FlexRow>{code}<CopyButton copy={children} icon="copy" iconOnly/></FlexRow> : code;
};

const MarkdownLink: FC<ChildrenProps & { href?: string }> = ({ href = '', children }) => {
  if(href.endsWith('.zip')) {
    return <span style={{ '--icon-color': 'var(--color-brand)' }}><LinkButton href={href} external icon="download" appearance="menu">{children}</LinkButton></span>;
  }

  return /^https?:/.test(href)
    ? <ExternalLink href={href}>{children}</ExternalLink>
    : <Link href={href}>{children}</Link>;
};

const MarkdownSteps: FC<ChildrenProps> = ({ children }) => {
  // unwrap the `<li>`s, because `Steps` renders its own. This also skips the line breaks between them.
  const items = Children.toArray(children).filter((child) => isValidElement<ChildrenProps>(child));

  return <Steps>{items.map((item) => <Fragment key={item.key}>{item.props.children}</Fragment>)}</Steps>;
};

const components = {
  a: MarkdownLink,
  code: InlineCode,
  codeblock: CodeBlock,
  example: BrandingExample,
  examples: BrandingExamples,
  guide: IntegrationGuideBanner,
  h2: ({ children, id }: ChildrenProps & { id?: string }) => <Headline id={id!}>{children}</Headline>,
  logo: BrandingLogo,
  logos: BrandingLogos,
  notice: ({ children, type }: ChildrenProps & Pick<NoticeProps, 'type'>) => <Notice type={type}>{children}</Notice>,
  ol: MarkdownSteps,
  strong: ({ children }: ChildrenProps) => <b>{children}</b>,
  table: ({ children }: ChildrenProps) => <Table>{children}</Table>,
  th: ({ children, small }: ChildrenProps & { small?: boolean }) => <Table.HeaderCell small={small}>{children}</Table.HeaderCell>,
  ul: ({ children }: ChildrenProps) => <List>{children}</List>,
} satisfies MDXComponents;

/** Maps the elements of compiled markdown files to components, used by `@next/mdx` */
export function useMDXComponents(): MDXComponents {
  return components;
}

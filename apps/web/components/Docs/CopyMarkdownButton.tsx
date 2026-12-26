'use client';

import { Button } from '@gw2treasures/ui/components/Form/Button';
import { Tip } from '@gw2treasures/ui/components/Tip/Tip';
import { type FC, useEffect, useState } from 'react';

interface CopyMarkdownButtonProps {
  /** Path of the raw markdown */
  href: string,
}

const icons = {
  idle: 'copy',
  loading: 'loading',
  success: 'checkmark',
  error: 'cancel',
} as const;

/** Copies the raw markdown of a doc. It is only loaded on click, so it's not part of every page. */
export const CopyMarkdownButton: FC<CopyMarkdownButtonProps> = ({ href }) => {
  const [state, setState] = useState<keyof typeof icons>('idle');

  useEffect(() => {
    if(state === 'success' || state === 'error') {
      const timeout = setTimeout(() => setState('idle'), 1000);
      return () => clearTimeout(timeout);
    }
  }, [state]);

  const handleCopy = async () => {
    // the button is not disabled while loading, because it would lose focus
    if(state === 'loading') {
      return;
    }

    setState('loading');

    // show the loading icon for at least 300ms, so it doesn't flash on fast connections
    const minLoadingTime = new Promise((resolve) => setTimeout(resolve, 300));

    try {
      // pass the promise to the clipboard, because Safari only allows access directly in the click handler and not after loading the markdown
      await navigator.clipboard.write([new ClipboardItem({ 'text/plain': loadMarkdown(href) })]);
      await minLoadingTime;
      setState('success');
    } catch(error) {
      console.error('Could not copy markdown', error);
      await minLoadingTime;
      setState('error');
    }
  };

  return (
    <Tip tip="Copy as Markdown">
      <Button
        appearance="tertiary"
        icon={icons[state]}
        iconOnly
        onClick={handleCopy}
        aria-label="Copy as Markdown"/>
    </Tip>
  );
};

async function loadMarkdown(href: string): Promise<Blob> {
  const response = await fetch(href);

  if(!response.ok) {
    throw new Error(`Could not load ${href} (${response.status})`);
  }

  return new Blob([await response.text()], { type: 'text/plain' });
}

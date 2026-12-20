'use client';

import { Button } from '@gw2treasures/ui/components/Form/Button';
import { Notice } from '@gw2treasures/ui/components/Notice/Notice';
import { useEffect } from 'react';

export interface ErrorPageProps {
  error: unknown,
  retry: () => void,
}

export default function ErrorPage({ error, retry }: ErrorPageProps) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  // errors from server components only include a generic message and a digest in production
  const message = error instanceof Error ? error.message : String(error);
  const digest = error instanceof Error && 'digest' in error ? String(error.digest) : undefined;

  return (
    <>
      <Notice type="error">
        Something went wrong: {message}
        {digest && (<div style={{ color: 'var(--color-text-muted)', marginTop: 4, fontSize: 14 }}>Digest: {digest}</div>)}
      </Notice>

      <Button icon="revision" onClick={() => retry()}>Try again</Button>
    </>
  );
}

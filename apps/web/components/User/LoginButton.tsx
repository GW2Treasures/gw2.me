'use client';

import { LinkButton } from '@gw2treasures/ui/components/Form/Button';
import { useCallback, useEffect, useState, type FC } from 'react';
import { getAuthenticationOptions, submitAuthentication } from '../Passkey/actions';
import { handleSuccessfulAuthentication } from '../Passkey/utils.client';
import { useRouter } from 'next/navigation';
import { startAuthentication } from '@simplewebauthn/browser';
import { getContinueUrl } from '@/lib/interstitials/continue-url';

export const LoginButton: FC = () => {
  const [loading, setLoading] = useState(false);
  const [immediateUiSupported, setImmediateUiSupported] = useState(false);
  const router = useRouter();

  useEffect(() => {
    isImmediateUiSupported().then(setImmediateUiSupported);
  }, []);

  const handleClick = useCallback(async (e: React.MouseEvent<HTMLAnchorElement>) => {
    // fall back to the regular link if immediate mode is not supported or the user wants to open the link elsewhere
    if (!immediateUiSupported || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
      return;
    }

    e.preventDefault();

    // ignore repeated clicks while authentication is in progress
    if (loading) {
      return;
    }

    setLoading(true);

    try {
      // generate challenge
      const { options, challenge } = await getAuthenticationOptions({ ignoreRememberedUser: true });

      const authentication = await startAuthentication({
        optionsJSON: options,
        overrideGetOptions: (opts) => {
          // @ts-expect-error: `uiMode` is not yet supported in TypeScript
          opts.uiMode = 'immediate';
          opts.publicKey!.allowCredentials = [];
          return opts;
        }
      });

      const result = await submitAuthentication(challenge, authentication, { ignoreRememberedUser: true });

      // don't use handleAuthenticationResult for failures, it would signal the browser that the passkey is unknown
      if (!result.success) {
        router.push('/login');
        return;
      }

      await handleSuccessfulAuthentication(result);
      router.push(getContinueUrl());
    } catch {
      router.push('/login');
    } finally {
      setLoading(false);
    }
  }, [immediateUiSupported, loading, router]);

  return (
    <LinkButton appearance="menu" href="/login" icon={loading ? 'loading' : 'user'} onClick={handleClick}>Login</LinkButton>
  );
};

async function isImmediateUiSupported() {
  if (!window.PublicKeyCredential || !PublicKeyCredential.getClientCapabilities) {
    return false;
  }
  try {
    const capabilities = await PublicKeyCredential.getClientCapabilities();
    return Boolean(capabilities?.immediateGet);
  } catch {
    return false;
  }
}

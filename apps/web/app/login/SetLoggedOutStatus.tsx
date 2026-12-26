'use client';

import { useEffect, type FC } from 'react';

/** Updates the FedCM login status after logging out. Server actions can't send the `Set-Login` header. */
export const SetLoggedOutStatus: FC = () => {
  useEffect(() => {
    navigator.login?.setStatus('logged-out');
  }, []);

  return null;
};

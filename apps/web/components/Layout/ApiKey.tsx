import type { FC } from 'react';
import { Code } from './Code';

export interface ApiKeyProps {
  apiKey: string,
}

/** Displays a Guild Wars 2 API key, wrapped in the middle into two lines of equal length */
export const ApiKey: FC<ApiKeyProps> = ({ apiKey }) => (
  <Code inline borderless>
    {/* use a fixed width, otherwise the key is wrapped into even more lines in tables with many columns */}
    <span style={{ width: '36ch', display: 'inline-block', wordBreak: 'break-all' }}>{apiKey.slice(0, 36)}<wbr/>{apiKey.slice(36)}</span>
  </Code>
);

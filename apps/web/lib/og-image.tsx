import { ImageResponse } from 'next/og';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { ReactElement } from 'react';

export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

const background = 'linear-gradient(to bottom, #b7000d, #94000a)';

export interface OgImageOptions {
  /** The page title, rendered as the main headline */
  title: string,

  /** Short description shown below the title */
  description: string,

  /** Optional section shown in the breadcrumb next to the logo (e.g. "Developer Documentation") */
  section?: string,
}

/**
 * Renders the Open Graph image for a page.
 * Used by the `opengraph-image.tsx` files of public pages.
 */
export function createOgImage({ title, description, section }: OgImageOptions) {
  // use a smaller font size for long titles so they fit in 2 lines
  const titleSize = title.length > 28 ? 80 : 92;

  return render(
    <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', width: '100%', height: '100%', padding: 64, backgroundImage: background, fontFamily: 'Wotfard', color: '#fff' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
        <Logo size={52}/>
        <div style={{ fontFamily: 'Bitter', fontSize: 40 }}>gw2.me</div>
        {section && <div style={{ fontSize: 34, color: 'rgba(255,255,255,.65)', marginLeft: 4 }}>/</div>}
        {section && <div style={{ fontSize: 34, color: 'rgba(255,255,255,.65)' }}>{section}</div>}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column' }}>
        <div style={{ fontFamily: 'Bitter', fontSize: titleSize, lineHeight: 1.2, textWrap: 'balance' }}>{title}</div>
        <div style={{ width: 140, height: 4, borderRadius: 2, backgroundColor: '#fff', marginTop: 32, marginBottom: 32 }}/>
        <div style={{ fontSize: 34, color: 'rgba(255,255,255,.8)', lineHeight: 1.35, maxWidth: 1000, textWrap: 'pretty' }}>{description}</div>
      </div>
    </div>
  );
}

export interface LandingOgImageOptions {
  /** Tagline shown below the gw2.me wordmark */
  tagline: string,
}

/**
 * Renders the Open Graph image of the landing page: a large logo next to the gw2.me wordmark and tagline.
 * Also used as fallback for all pages without their own image.
 */
export function createLandingOgImage({ tagline }: LandingOgImageOptions) {
  return render(
    <div style={{ display: 'flex', alignItems: 'center', width: '100%', height: '100%', padding: '0 96px', gap: 64, backgroundImage: background, fontFamily: 'Wotfard', color: '#fff' }}>
      <Logo size={340}/>
      <div style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
        <div style={{ fontFamily: 'Bitter', fontSize: 132, lineHeight: 1 }}>gw2.me</div>
        <div style={{ fontSize: 42, lineHeight: 1.35, color: 'rgba(255,255,255,.8)', marginTop: 32, textWrap: 'balance' }}>{tagline}</div>
      </div>
    </div>
  );
}

function Logo({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none">
      <path stroke="#fff" strokeLinecap="round" d="M4.5 6.5V4a3.5 3.5 0 0 1 6.663-1.5"/>
      <path fill="#fff" fillRule="evenodd" clipRule="evenodd" d="M4.5 6a.5.5 0 0 0-.416.223l-2 3a.5.5 0 0 0 .062.63l5.5 5.5a.5.5 0 0 0 .708 0l5.5-5.5a.5.5 0 0 0 .062-.63l-2-3A.5.5 0 0 0 11.5 6h-7ZM8 11a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z"/>
    </svg>
  );
}

async function render(element: ReactElement) {
  const [bitter, wotfard] = await Promise.all([
    // ImageResponse supports ttf, otf and woff, but not woff2
    readFile(join(process.cwd(), 'node_modules/@fontsource/bitter/files/bitter-latin-700-normal.woff')),
    readFile(join(process.cwd(), 'fonts/wotfard-regular-webfont.ttf')),
  ]);

  return new ImageResponse(element, {
    ...size,
    fonts: [
      { name: 'Bitter', data: bitter, weight: 700, style: 'normal' },
      { name: 'Wotfard', data: wotfard, weight: 400, style: 'normal' },
    ],
  });
}

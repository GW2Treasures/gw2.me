import { describe, expect, it } from 'vitest';
import sharp from 'sharp';
import { getAccentColor } from './accent-color';

function createImage(background: string, foreground?: string) {
  const rect = foreground ? `<rect x="32" y="32" width="64" height="64" fill="${foreground}"/>` : '';

  return sharp(Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128"><rect width="128" height="128" fill="${background}"/>${rect}</svg>`
  )).png().toBuffer();
}

describe('getAccentColor', () => {
  it('returns the color of a single color image', async () => {
    expect(await getAccentColor(await createImage('#b7000d'))).toBe('rgb(183 0 13)');
  });

  it('ignores white', async () => {
    expect(await getAccentColor(await createImage('#ffffff', '#0000ff'))).toMatch(/^rgb\(\d{1,2} \d{1,2} 25\d\)$/);
  });

  it('prefers a small vivid color over a large dull background', async () => {
    const color = await getAccentColor(await createImage('#0c1e38', '#ffd020'));
    const [r, , b] = color!.match(/\d+/g)!.map(Number);
    expect(r).toBeGreaterThan(200);
    expect(b).toBeLessThan(80);
  });

  it('returns undefined for grayscale images', async () => {
    expect(await getAccentColor(await createImage('#000000', '#cccccc'))).toBeUndefined();
  });

  it('returns undefined for fully transparent images', async () => {
    expect(await getAccentColor(await createImage('none'))).toBeUndefined();
  });

  it('returns undefined for invalid images', async () => {
    expect(await getAccentColor(Buffer.from('not an image'))).toBeUndefined();
  });
});

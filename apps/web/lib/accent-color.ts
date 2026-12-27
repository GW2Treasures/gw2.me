import 'server-only';
import sharp from 'sharp';

const SIZE = 32;
const HUE_BUCKETS = 12;

/** Colors with less chroma than this (0-255) are considered gray */
const MIN_CHROMA = 24;

/**
 * Get the most prominent vivid color of an image as CSS color.
 *
 * Pixels are grouped by hue and weighted by their chroma, so a small vivid logo wins against a large dull background,
 * and different hues are not mixed. Returns `undefined` if the image is grayscale or can't be read.
 */
export async function getAccentColor(image: Uint8Array): Promise<string | undefined> {
  let pixels: Buffer;

  try {
    pixels = await sharp(image)
      .resize(SIZE, SIZE, { fit: 'fill' })
      .toColorspace('srgb')
      .ensureAlpha()
      .raw()
      .toBuffer();
  } catch {
    return undefined;
  }

  const buckets = Array.from({ length: HUE_BUCKETS }, () => ({ r: 0, g: 0, b: 0, weight: 0 }));

  for(let i = 0; i < pixels.length; i += 4) {
    const [r, g, b, alpha] = pixels.subarray(i, i + 4);
    const max = Math.max(r, g, b);
    const chroma = max - Math.min(r, g, b);

    if(chroma < MIN_CHROMA) {
      continue;
    }

    // hue in the range [0, 6)
    const hue =
      max === r ? ((g - b) / chroma + 6) % 6 :
      max === g ? (b - r) / chroma + 2 :
      (r - g) / chroma + 4;

    const weight = chroma ** 2 * (alpha / 255);
    const bucket = buckets[Math.round(hue / 6 * HUE_BUCKETS) % HUE_BUCKETS];

    bucket.r += r * weight;
    bucket.g += g * weight;
    bucket.b += b * weight;
    bucket.weight += weight;
  }

  const { r, g, b, weight } = buckets.reduce((best, bucket) => bucket.weight > best.weight ? bucket : best);

  if(weight === 0) {
    return undefined;
  }

  return `rgb(${Math.round(r / weight)} ${Math.round(g / weight)} ${Math.round(b / weight)})`;
}

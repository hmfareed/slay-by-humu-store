import { describe, expect, it, vi } from 'vitest';
import {
  UPLOAD_BUDGET_BYTES,
  compressImage,
  compressImages,
  fitsUploadLimit,
  type Encoder,
} from '@/src/lib/compressImage';

const MB = 1024 * 1024;

const photo = (bytes: number, type = 'image/jpeg', name = 'IMG_1234.jpeg') =>
  new File([new Uint8Array(bytes)], name, { type });

// A fake canvas encoder: output size grows with dimension² and quality,
// roughly like a real JPEG. `fullSize` is the size at 2000px, quality 0.85.
const fakeEncoder = (fullSize: number, { webp = true } = {}): Encoder =>
  vi.fn(async (_file, dimension, type, quality) => {
    const outType = type === 'image/webp' && !webp ? 'image/png' : type;
    const scale = (dimension / 2000) ** 2 * (quality / 0.85);
    const bytes = Math.round(fullSize * scale * (outType === 'image/png' ? 3 : 1));
    return new Blob([new Uint8Array(bytes)], { type: outType });
  });

describe('compressImage', () => {
  it('shrinks a large phone photo to a JPEG under the budget', async () => {
    const original = photo(9 * MB);
    const encode = fakeEncoder(3 * MB);
    const result = await compressImage(original, UPLOAD_BUDGET_BYTES, encode);
    expect(result.size).toBeLessThanOrEqual(UPLOAD_BUDGET_BYTES);
    expect(result.type).toBe('image/jpeg');
    expect(result.name).toBe('IMG_1234.jpg');
    // First attempt (2000px, quality 0.85) was already small enough
    expect(encode).toHaveBeenCalledTimes(1);
  });

  it('steps quality, then size, down until it fits', async () => {
    const encode = fakeEncoder(12 * MB);
    const result = await compressImage(photo(20 * MB), 2 * MB, encode);
    expect(result.size).toBeLessThanOrEqual(2 * MB);
    const calls = (encode as ReturnType<typeof vi.fn>).mock.calls.map(([, dim, , q]) => [dim, q]);
    expect(calls[0]).toEqual([2000, 0.85]);
    expect(calls.some(([dim]) => (dim as number) < 2000)).toBe(true);
  });

  it('keeps a small original when re-encoding would not make it smaller', async () => {
    const original = photo(200 * 1024);
    const result = await compressImage(original, UPLOAD_BUDGET_BYTES, fakeEncoder(1 * MB));
    expect(result).toBe(original);
  });

  it('keeps transparency by using WebP for PNGs', async () => {
    const result = await compressImage(photo(8 * MB, 'image/png', 'logo.png'), UPLOAD_BUDGET_BYTES, fakeEncoder(2 * MB));
    expect(result.type).toBe('image/webp');
    expect(result.name).toBe('logo.webp');
  });

  it('falls back to JPEG where the browser cannot encode WebP', async () => {
    const result = await compressImage(
      photo(8 * MB, 'image/png', 'logo.png'),
      UPLOAD_BUDGET_BYTES,
      fakeEncoder(2 * MB, { webp: false }),
    );
    expect(result.type).toBe('image/jpeg');
  });

  it('leaves GIFs, SVGs, non-images and undecodable files unchanged', async () => {
    const encode = fakeEncoder(1 * MB);
    for (const file of [photo(6 * MB, 'image/gif', 'a.gif'), photo(10, 'image/svg+xml', 'a.svg'), photo(10, 'application/pdf', 'a.pdf')]) {
      expect(await compressImage(file, UPLOAD_BUDGET_BYTES, encode)).toBe(file);
    }
    expect(encode).not.toHaveBeenCalled();

    const heic = photo(6 * MB, 'image/heic', 'IMG.heic');
    expect(await compressImage(heic, UPLOAD_BUDGET_BYTES, vi.fn(async () => null))).toBe(heic);
  });

  it('returns the smallest attempt if nothing fits', async () => {
    const result = await compressImage(photo(50 * MB), 1024, fakeEncoder(40 * MB));
    expect(result.size).toBeLessThan(50 * MB);
    expect(result.size).toBeGreaterThan(1024);
  });
});

describe('compressImages', () => {
  it('splits the budget so several photos fit in one upload', async () => {
    const photos = [photo(8 * MB), photo(8 * MB), photo(8 * MB)];
    const result = await compressImages(photos, fakeEncoder(3 * MB));
    expect(result).toHaveLength(3);
    expect(fitsUploadLimit(result)).toBe(true);
  });

  it('flags uploads that are still too large', () => {
    expect(fitsUploadLimit([photo(3 * MB), photo(2 * MB)])).toBe(false);
    expect(fitsUploadLimit([photo(1 * MB)])).toBe(true);
  });
});

// Shrinks photos in the browser before they're uploaded.
//
// Vercel rejects any request body over 4.5 MB before it reaches the API, and a
// photo straight off a phone camera is often bigger than that. Photos are
// scaled down to at most MAX_DIMENSION pixels on the long side (plenty for the
// store, and Cloudinary resizes again when serving) and re-encoded, stepping
// the quality and size down until they fit the request's byte budget.

/** Total bytes the photos in one upload may use: under Vercel's 4.5 MB limit, leaving room for the form fields. */
export const UPLOAD_BUDGET_BYTES = 4 * 1024 * 1024;
const MAX_DIMENSION = 2000;
const QUALITIES = [0.85, 0.75, 0.65, 0.55];
const MIN_DIMENSION = 600;

// Formats re-encoding would break (animation, vectors) are uploaded unchanged
const PASSTHROUGH_TYPES = new Set(['image/gif', 'image/svg+xml']);

export type Encoder = (
  file: File,
  maxDimension: number,
  type: string,
  quality: number,
) => Promise<Blob | null>;

// Draws the photo onto a canvas at most `maxDimension` pixels on its long
// side and encodes it. Returns null if the browser can't decode the file
// (for example HEIC photos in desktop Chrome).
export const canvasEncoder: Encoder = async (file, maxDimension, type, quality) => {
  let bitmap: ImageBitmap;
  try {
    // Respect the phone's rotation flag so photos aren't sideways
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    return null;
  }
  const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  if (type === 'image/jpeg') {
    // JPEG has no transparency: put see-through areas on white, not black
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
  }
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
};

const renamed = (name: string, type: string) => {
  const ext = type === 'image/webp' ? 'webp' : 'jpg';
  return `${name.replace(/\.[^.]+$/, '') || 'photo'}.${ext}`;
};

/**
 * Returns a version of `file` no larger than `maxBytes` where possible.
 * Non-images, GIFs, SVGs, and files the browser can't decode come back unchanged,
 * as does a file that is already small enough and wouldn't get smaller.
 */
export async function compressImage(
  file: File,
  maxBytes: number = UPLOAD_BUDGET_BYTES,
  encode: Encoder = canvasEncoder,
): Promise<File> {
  if (!file.type.startsWith('image/') || PASSTHROUGH_TYPES.has(file.type)) return file;

  // PNG/WebP may be transparent, so keep transparency with WebP; photos become JPEG
  const keepsAlpha = file.type === 'image/png' || file.type === 'image/webp';
  const preferred = keepsAlpha ? 'image/webp' : 'image/jpeg';

  let best: Blob | null = null;
  for (let dimension = MAX_DIMENSION; dimension >= MIN_DIMENSION; dimension = Math.round(dimension * 0.75)) {
    for (const quality of QUALITIES) {
      let blob = await encode(file, dimension, preferred, quality);
      if (blob === null) return file; // can't decode: let the server deal with the original
      // Browsers without WebP encoding hand back PNG, which doesn't shrink; use JPEG instead
      if (blob.type !== preferred) blob = (await encode(file, dimension, 'image/jpeg', quality)) ?? blob;
      if (!best || blob.size < best.size) best = blob;
      if (blob.size <= maxBytes) {
        // Don't swap a small original for a bigger re-encode
        if (file.size <= maxBytes && file.size <= blob.size) return file;
        return new File([blob], renamed(file.name, blob.type), { type: blob.type, lastModified: file.lastModified });
      }
    }
  }
  // Couldn't get under the budget; send the smallest version we made
  if (best && best.size < file.size) {
    return new File([best], renamed(file.name, best.type), { type: best.type, lastModified: file.lastModified });
  }
  return file;
}

/** Compresses several photos so that together they fit in one upload. */
export async function compressImages(files: File[], encode: Encoder = canvasEncoder): Promise<File[]> {
  if (files.length === 0) return [];
  const perFile = Math.floor(UPLOAD_BUDGET_BYTES / files.length);
  return Promise.all(files.map((file) => compressImage(file, perFile, encode)));
}

export const totalBytes = (files: File[]) => files.reduce((sum, f) => sum + f.size, 0);

/** True when these files fit in one upload request. */
export const fitsUploadLimit = (files: File[]) => totalBytes(files) <= UPLOAD_BUDGET_BYTES;

export const TOO_LARGE_MESSAGE = 'These photos are too large to upload. Please choose smaller photos.';

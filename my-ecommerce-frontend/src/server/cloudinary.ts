import { v2 as cloudinary, type UploadApiOptions } from 'cloudinary';

let configured = false;

const getCloudinary = () => {
  if (!configured) {
    cloudinary.config({
      cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
      api_key: process.env.CLOUDINARY_API_KEY,
      api_secret: process.env.CLOUDINARY_API_SECRET,
    });
    configured = true;
  }
  return cloudinary;
};

// Uploads an uploaded file straight from memory (Vercel has no persistent disk)
// and returns its HTTPS URL.
export async function uploadImage(file: File, options: UploadApiOptions = {}): Promise<string> {
  const data = Buffer.from(await file.arrayBuffer()).toString('base64');
  const dataUri = `data:${file.type || 'application/octet-stream'};base64,${data}`;
  const result = await getCloudinary().uploader.upload(dataUri, options);
  return result.secure_url;
}

export async function uploadImages(files: File[], options: UploadApiOptions = {}): Promise<string[]> {
  const urls: string[] = [];
  for (const file of files) urls.push(await uploadImage(file, options));
  return urls;
}

// The public ID Cloudinary needs to delete an image, from one of this
// account's delivery URLs, e.g.
// https://res.cloudinary.com/<cloud>/image/upload/v1700000000/reviews/abc.jpg -> "reviews/abc".
// Returns null for anything else (other hosts, other Cloudinary accounts), so
// only our own uploads are ever deleted. Stored URLs are always plain upload
// URLs; anything unexpected just isn't found by Cloudinary.
export function publicIdFromUrl(url: unknown, cloudName = process.env.CLOUDINARY_CLOUD_NAME): string | null {
  if (typeof url !== 'string' || !url) return null;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.hostname !== 'res.cloudinary.com') return null;
  const match = parsed.pathname.match(/^\/([^/]+)\/image\/upload\/(?:v\d+\/)?(.+)\.[a-z0-9]+$/i);
  if (!match) return null;
  const [, cloud, publicId] = match;
  if (cloudName && cloud !== cloudName) return null;
  return decodeURIComponent(publicId);
}

// Deletes our own uploaded images by URL. Never throws: a photo that can't be
// deleted must not stop the rest of an account deletion. Returns how many
// Cloudinary reported deleted.
export async function deleteImages(urls: unknown[]): Promise<number> {
  const ids = [...new Set(urls.map((url) => publicIdFromUrl(url)).filter((id): id is string => !!id))];
  if (ids.length === 0) return 0;
  try {
    const result = await getCloudinary().api.delete_resources(ids);
    return Object.values(result.deleted ?? {}).filter((status) => status === 'deleted').length;
  } catch (error) {
    console.error(`Could not delete ${ids.length} image(s) from Cloudinary:`, error);
    return 0;
  }
}

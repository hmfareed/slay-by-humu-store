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

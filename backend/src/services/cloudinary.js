import { v2 as cloudinary } from 'cloudinary';

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
  secure: true,
});

function uploadOptimizedImage(buffer, folder) {
  if (!process.env.CLOUDINARY_CLOUD_NAME || !process.env.CLOUDINARY_API_KEY || !process.env.CLOUDINARY_API_SECRET) {
    const error = new Error('Configure CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET before uploading product images.');
    error.status = 503;
    throw error;
  }
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream({
      folder,
      resource_type: 'image',
      format: 'webp',
      transformation: [{ quality: 'auto', fetch_format: 'webp' }],
    }, (error, result) => {
      if (error) return reject(error);
      if (!result?.secure_url || result.format !== 'webp') return reject(new Error('Cloudinary did not return a WebP image.'));
      return resolve({ url: result.secure_url, publicId: result.public_id });
    });
    stream.end(buffer);
  });
}

export function uploadProductImage(buffer) {
  return uploadOptimizedImage(buffer, 'kenakata/products');
}

export function uploadUserAvatar(buffer) {
  return uploadOptimizedImage(buffer, 'kenakata/avatars');
}

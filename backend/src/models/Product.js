import mongoose from 'mongoose';

function isCloudinaryWebp(value) {
  if (!process.env.CLOUDINARY_CLOUD_NAME) return false;
  try {
    const imageUrl = new URL(value);
    return imageUrl.protocol === 'https:'
      && imageUrl.hostname === 'res.cloudinary.com'
      && imageUrl.pathname.startsWith(`/${process.env.CLOUDINARY_CLOUD_NAME}/image/upload/`)
      && imageUrl.pathname.toLowerCase().endsWith('.webp');
  } catch {
    return false;
  }
}

function isHttpsUrl(value) {
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
}

const mediaItemSchema = new mongoose.Schema({
  type: { type: String, enum: ['image', 'video'], required: true },
  url: {
    type: String,
    trim: true,
    required: true,
    validate: {
      validator(value) {
        return this.type === 'image' ? isCloudinaryWebp(value) : isHttpsUrl(value);
      },
      message: 'Gallery images must be Cloudinary WebP uploads and video URLs must use HTTPS.',
    },
  },
  poster: {
    type: String,
    trim: true,
    validate: {
      validator: (value) => value == null || isCloudinaryWebp(value),
      message: 'Video posters must be Cloudinary WebP images.',
    },
  },
}, { _id: false, strict: 'throw' });

const sourcingSchema = new mongoose.Schema({
  supplierLocation: { type: String, trim: true, maxlength: 200, default: '' },
  supplierContact: { type: String, trim: true, maxlength: 100, default: '' },
  originalCost: { type: Number, min: 0, default: 0 },
  shippingCost: { type: Number, min: 0, default: 0 },
  marketingCost: { type: Number, min: 0, default: 0 },
  landedCost: { type: Number, min: 0, default: 0 },
  margin: { type: Number, default: 0 },
}, { _id: false, strict: 'throw' });

const productSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 160 },
  slug: { type: String, required: true, trim: true, lowercase: true, unique: true },
  description: { type: String, trim: true, maxlength: 5000, default: '' },
  category: { type: String, required: true, trim: true, maxlength: 80 },
  attributes: { type: mongoose.Schema.Types.Mixed, default: {} },
  sourcing: { type: sourcingSchema, default: undefined, select: false },
  price: { type: Number, required: true, min: 1 },
  originalPrice: { type: Number, min: 0 },
  compareAtPrice: { type: Number, min: 0 },
  discountPercent: {
    type: Number,
    min: 0,
    max: 99,
    validate: { validator: (value) => value == null || Number.isInteger(value) },
  },
  stock: { type: Number, required: true, min: 0, validate: Number.isInteger },
  images: {
    type: [{
      type: String,
      trim: true,
      validate: {
        validator: isCloudinaryWebp,
        message: 'Product images must be HTTPS WebP uploads from the configured Cloudinary account.',
      },
    }],
    default: [],
    validate: { validator: (images) => images.length > 0, message: 'Upload at least one Cloudinary product image.' },
  },
  media: { type: [mediaItemSchema], default: [] },
  videoUrl: {
    type: String,
    trim: true,
    validate: {
      validator: (value) => value == null || isHttpsUrl(value),
      message: 'Product video URLs must use HTTPS.',
    },
  },
  visible: { type: Boolean, default: true },
  flashSale: {
    active: { type: Boolean, default: false },
    price: { type: Number, min: 1 },
    startsAt: Date,
    endsAt: Date,
  },
  unitsSold: { type: Number, min: 0, default: 0 },
}, { timestamps: true, strict: 'throw' });

productSchema.index({ name: 'text', description: 'text', category: 'text' });
productSchema.index({ visible: 1, category: 1, createdAt: -1 });

export default mongoose.model('Product', productSchema);

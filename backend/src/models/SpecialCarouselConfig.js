import mongoose from 'mongoose';

function isHttpsUrl(value) {
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
}

const itemSchema = new mongoose.Schema({
  product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
  image: {
    type: String,
    trim: true,
    default: '',
    validate: { validator: (value) => !value || isHttpsUrl(value), message: 'Carousel images must use HTTPS.' },
  },
}, { _id: false, strict: 'throw' });

const specialCarouselSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true, default: 'homepage', enum: ['homepage'] },
  enabled: { type: Boolean, default: true },
  title: { type: String, trim: true, maxlength: 60, default: 'Special for You' },
  itemCount: { type: Number, min: 2, max: 25, default: 10 },
  slideDelay: { type: Number, min: 1000, max: 15000, default: 2000 },
  animationSpeed: { type: Number, min: 150, max: 2000, default: 450 },
  items: {
    type: [itemSchema],
    default: [],
    validate: {
      validator(items) {
        const ids = items.map((item) => String(item.product));
        return ids.length <= 25 && new Set(ids).size === ids.length;
      },
      message: 'Carousel items must be unique and capped at 25 products.',
    },
  },
}, { timestamps: true, strict: 'throw' });

export default mongoose.model('SpecialCarouselConfig', specialCarouselSchema);

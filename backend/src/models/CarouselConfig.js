import mongoose from 'mongoose';

function isHttpsUrl(value) {
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
}

const slideSchema = new mongoose.Schema({
  id: { type: String, required: true, trim: true, maxlength: 80 },
  image: {
    type: String,
    trim: true,
    default: '',
    validate: { validator: (value) => !value || isHttpsUrl(value), message: 'Banner images must use HTTPS.' },
  },
  badge: { type: String, trim: true, maxlength: 60, default: '' },
  title: { type: String, trim: true, maxlength: 200, default: '' },
  description: { type: String, trim: true, maxlength: 500, default: '' },
  showOverlay: { type: Boolean, default: true },
  showButton: { type: Boolean, default: true },
  showBadge: { type: Boolean, default: true },
  active: { type: Boolean, default: true },
  ctaLabel: { type: String, trim: true, maxlength: 60, default: 'দেখুন' },
  actionType: { type: String, enum: ['shop', 'deals', 'category', 'link'], default: 'shop' },
  actionValue: { type: String, trim: true, maxlength: 2048, default: '' },
  highlightText: { type: String, trim: true, maxlength: 70, default: '' },
  discountPercent: { type: Number, min: 0, max: 99, default: 0 },
  dealsOnly: { type: Boolean, default: false },
  category: { type: String, trim: true, maxlength: 80, default: '' },
}, { _id: false, strict: 'throw' });

const carouselConfigSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true, enum: ['homepage'] },
  slides: {
    type: [slideSchema],
    required: true,
    validate: {
      validator: (slides) => slides.length >= 1
        && slides.length <= 8
        && slides.every((slide) => ['id', 'image', 'badge', 'title', 'description', 'showOverlay', 'showButton', 'showBadge', 'active', 'ctaLabel', 'actionType', 'actionValue', 'highlightText', 'discountPercent', 'dealsOnly', 'category'].every((key) => key in slide || slide[key] === undefined)),
    },
  },
}, { timestamps: true, strict: 'throw' });

export default mongoose.model('CarouselConfig', carouselConfigSchema);

import mongoose from 'mongoose';

function isHttpsUrl(value) {
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
}

const homeCategorySchema = new mongoose.Schema({
  category: { type: String, required: true, trim: true, maxlength: 80 },
  title: { type: String, required: true, trim: true, maxlength: 120 },
  image: {
    type: String,
    trim: true,
    default: '',
    validate: { validator: (value) => !value || isHttpsUrl(value), message: 'Category images must use HTTPS.' },
  },
  visible: { type: Boolean, default: true },
  order: { type: Number, min: 0, max: 10000, default: 0 },
}, { _id: false, strict: 'throw' });

const homeCategoryConfigSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true, enum: ['homepage'] },
  categories: {
    type: [homeCategorySchema],
    required: true,
    validate: {
      validator: (categories) => categories.length <= 80
        && new Set(categories.map((item) => item.category.toLowerCase())).size === categories.length,
    },
  },
}, { timestamps: true, strict: 'throw' });

export default mongoose.model('HomeCategoryConfig', homeCategoryConfigSchema);

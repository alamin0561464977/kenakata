import mongoose from 'mongoose';

const reviewSchema = new mongoose.Schema({
  product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true, index: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  rating: { type: Number, required: true, min: 1, max: 5, validate: Number.isInteger },
  comment: { type: String, required: true, trim: true, maxlength: 1000 },
  photos: {
    type: [{ type: String, trim: true, maxlength: 2048 }],
    default: [],
    validate: (photos) => photos.length <= 4,
  },
  verifiedPurchase: { type: Boolean, default: false },
  approved: { type: Boolean, default: false },
}, { timestamps: true, strict: 'throw' });

reviewSchema.index({ product: 1, user: 1 }, { unique: true });

export default mongoose.model('ProductReview', reviewSchema);

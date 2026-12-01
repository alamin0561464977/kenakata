import mongoose from 'mongoose';

const productInterestSchema = new mongoose.Schema({
  product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
  day: { type: Date, required: true },
  views: { type: Number, min: 0, default: 0 },
}, { timestamps: true, strict: 'throw' });

productInterestSchema.index({ product: 1, day: 1 }, { unique: true });

export default mongoose.model('ProductInterest', productInterestSchema);

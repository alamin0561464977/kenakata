import mongoose from 'mongoose';

const transactionSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', unique: true, sparse: true },
  type: { type: String, enum: ['cashback', 'payment', 'adjustment'], required: true },
  amount: { type: Number, required: true },
  description: { type: String, required: true, maxlength: 200 },
}, { timestamps: true, strict: 'throw' });

export default mongoose.model('WalletTransaction', transactionSchema);

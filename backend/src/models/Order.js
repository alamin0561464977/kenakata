import mongoose from 'mongoose';

const orderSchema = new mongoose.Schema({
  code: { type: String, required: true, unique: true, index: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  items: [{
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    name: { type: String, required: true },
    quantity: { type: Number, required: true, min: 1, validate: Number.isInteger },
    unitPrice: { type: Number, required: true, min: 1 },
    attributes: { type: mongoose.Schema.Types.Mixed, default: {} },
  }],
  subtotal: { type: Number, min: 1 },
  deliveryCharge: { type: Number, min: 0, default: 0 },
  total: { type: Number, required: true, min: 1 },
  status: { type: String, enum: ['pending_payment', 'processing', 'shipped', 'out_for_delivery', 'delivered', 'cancelled'], default: 'pending_payment' },
  paymentMethod: { type: String, enum: ['bkash', 'nagad', 'rocket', 'wallet', 'cod'], required: true },
  paymentStatus: { type: String, enum: ['pending', 'paid', 'failed', 'refunded'], default: 'pending' },
  paidAt: Date,
  paymentId: { type: String, select: false },
  paymentTransactionId: { type: String, select: false },
  otpHash: { type: String, select: false },
  deliveredAt: Date,
  cashback: { type: Number, min: 0, default: 0 },
  shippingAddress: {
    recipient: { type: String, required: true },
    phone: { type: String, required: true },
    district: { type: String, required: true },
    thana: { type: String },
    village: { type: String },
    road: { type: String },
    address: { type: String },
  },
}, { timestamps: true, strict: 'throw' });

orderSchema.index({ user: 1, createdAt: -1 });
orderSchema.index({ createdAt: -1 });

export default mongoose.model('Order', orderSchema);

import mongoose from 'mongoose';

const checkoutConfigSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true, default: 'checkout' },
  deliveryChargeEnabled: { type: Boolean, default: false },
  deliveryCharge: { type: Number, min: 0, max: 100000, default: 0 },
  codEnabled: { type: Boolean, default: true },
  bkashEnabled: { type: Boolean, default: false },
}, { timestamps: true, strict: 'throw' });

export default mongoose.model('CheckoutConfig', checkoutConfigSchema);

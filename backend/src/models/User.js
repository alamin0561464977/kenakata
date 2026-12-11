import mongoose from 'mongoose';
import { randomUUID } from 'node:crypto';

const profileDetailSchema = new mongoose.Schema({
  key: { type: String, required: true, trim: true, maxlength: 60 },
  value: { type: mongoose.Schema.Types.Mixed, required: true },
}, { _id: false, strict: 'throw' });

const addressSchema = new mongoose.Schema({
  label: { type: String, trim: true, maxlength: 40, default: 'Home' },
  recipient: { type: String, trim: true, maxlength: 100 },
  phone: { type: String, trim: true, maxlength: 20 },
  address: { type: String, trim: true, maxlength: 500, required: true },
  district: { type: String, trim: true, maxlength: 80, required: true },
  postalCode: { type: String, trim: true, maxlength: 20 },
  country: { type: String, trim: true, maxlength: 80, default: 'Bangladesh' },
  isDefault: { type: Boolean, default: false },
}, { timestamps: true, strict: 'throw' });

const walletBalanceSchema = new mongoose.Schema({
  currency: { type: String, required: true, uppercase: true, trim: true, maxlength: 3 },
  balance: { type: Number, required: true, min: 0, default: 0 },
}, { _id: false, strict: 'throw' });

const userSchema = new mongoose.Schema({
  userId: { type: String, required: true, unique: true, sparse: true, default: randomUUID },
  name: { type: String, required: true, trim: true, maxlength: 100 },
  username: { type: String, required: true, trim: true, lowercase: true, unique: true, minlength: 3, maxlength: 30 },
  email: { type: String, required: true, trim: true, lowercase: true, unique: true, maxlength: 254 },
  firebaseUid: { type: String, trim: true, unique: true, sparse: true, select: false },
  emailVerified: { type: Boolean, required: true, default: false },
  phone: { type: String, trim: true, maxlength: 20 },
  phoneVerified: { type: Boolean, default: false },
  avatarUrl: { type: String, trim: true, maxlength: 2048, default: '' },
  favoriteProducts: { type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Product' }], default: [] },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, required: true, enum: ['customer', 'admin'], default: 'customer' },
  profileDetails: { type: [profileDetailSchema], default: [] },
  addressBook: { type: [addressSchema], default: [] },
  walletBalance: { type: Number, min: 0, default: 0 },
  walletBalances: {
    type: [walletBalanceSchema],
    default: () => [{ currency: 'BDT', balance: 0 }],
    validate: {
      validator: (balances) => new Set(balances.map(({ currency }) => currency)).size === balances.length,
      message: 'Wallet currencies must be unique.',
    },
  },
  preferences: {
    theme: { type: String, enum: ['light', 'dark'], default: 'light' },
    searchHistory: { type: [{ type: String, trim: true, maxlength: 100 }], default: [] },
    likedCategories: { type: [{ type: String, trim: true, maxlength: 80 }], default: [] },
    custom: { type: Map, of: mongoose.Schema.Types.Mixed, default: () => ({}) },
  },
  lastLoginAt: { type: Date, default: null },
}, { timestamps: true, strict: 'throw' });

userSchema.index({ role: 1, createdAt: -1 });

export default mongoose.model('User', userSchema);

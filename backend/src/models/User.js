import mongoose from 'mongoose';

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  username: { type: String, required: true, trim: true, lowercase: true, unique: true, minlength: 3, maxlength: 30 },
  email: { type: String, required: true, trim: true, lowercase: true, unique: true, maxlength: 254 },
  firebaseUid: { type: String, trim: true, unique: true, sparse: true, select: false },
  emailVerified: { type: Boolean, default: false },
  phone: { type: String, trim: true, maxlength: 20 },
  phoneVerified: { type: Boolean, default: false },
  avatarUrl: { type: String, trim: true, maxlength: 2048, default: '' },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: ['customer', 'admin'], default: 'customer', immutable: true },
  walletBalance: { type: Number, min: 0, default: 0 },
  preferences: {
    theme: { type: String, enum: ['light', 'dark'], default: 'light' },
  },
}, { timestamps: true, strict: 'throw' });

export default mongoose.model('User', userSchema);

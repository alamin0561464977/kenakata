import mongoose from 'mongoose';

const userVerificationSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  purpose: {
    type: String,
    enum: ['email-change', 'phone-change', 'email-verify', 'phone-verify', 'password-reset'],
    required: true,
  },
  target: { type: String, required: true, trim: true, maxlength: 254 },
  codeHash: { type: String, required: true, select: false },
  attempts: { type: Number, min: 0, max: 5, default: 0 },
  sentAt: { type: Date, required: true },
  expiresAt: { type: Date, required: true },
}, { timestamps: true, strict: 'throw' });

userVerificationSchema.index({ user: 1, purpose: 1 }, { unique: true });
userVerificationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.model('UserVerification', userVerificationSchema);

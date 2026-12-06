import mongoose from 'mongoose';

const signupVerificationSchema = new mongoose.Schema({
  firebaseUid: { type: String, required: true, unique: true, trim: true },
  email: { type: String, required: true, lowercase: true, trim: true, maxlength: 254 },
  name: { type: String, required: true, trim: true, maxlength: 100 },
  codeHash: { type: String, required: true, select: false },
  attempts: { type: Number, min: 0, max: 5, default: 0 },
  sentAt: { type: Date, required: true },
  expiresAt: { type: Date, required: true },
}, { timestamps: true, strict: 'throw' });

signupVerificationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.model('SignupVerification', signupVerificationSchema);

import mongoose from 'mongoose';

const fieldSchema = new mongoose.Schema({
  key: { type: String, required: true, trim: true, lowercase: true, match: /^[a-z][a-z0-9_]*$/ },
  label: { type: String, required: true, trim: true, maxlength: 80 },
  type: { type: String, enum: ['text', 'number', 'select'], required: true },
  options: { type: [String], default: [] },
  required: { type: Boolean, default: false },
}, { _id: false, strict: 'throw' });

const categorySchema = new mongoose.Schema({
  category: { type: String, required: true, trim: true, maxlength: 80, unique: true },
  fields: { type: [fieldSchema], default: [], validate: (fields) => fields.length <= 30 },
}, { timestamps: true, strict: 'throw' });

export default mongoose.model('CategorySchema', categorySchema);

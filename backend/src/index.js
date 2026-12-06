import mongoose from 'mongoose';
import app from './app.js';
import { validateEnvironment } from './config/env.js';

const port = Number(process.env.PORT || 5202);

validateEnvironment();
if (!process.env.ADMIN_EMAIL?.trim()) {
  console.warn('ADMIN_EMAIL is not configured; admin access is disabled until it is set.');
}

await mongoose.connect(process.env.MONGODB_URI);
app.listen(port, () => console.log(`BazarMax API listening on ${port}`));

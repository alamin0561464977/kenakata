import mongoose from 'mongoose';
import app from './app.js';
import { validateEnvironment } from './config/env.js';

const port = Number(process.env.PORT || 5202);

validateEnvironment();

await mongoose.connect(process.env.MONGODB_URI);
app.listen(port, () => console.log(`Kenakata API listening on ${port}`));

import mongoose from 'mongoose';
import { config, redactMongoTarget } from '../src/config/env.js';
import { createCloudinaryService } from '../src/services/media/cloudinary.js';
import { purgeExpiredCloudinaryMedia } from '../src/services/media/cleanup.js';

async function main() {
  if (!config.mongoUriConfigured) {
    console.error('MONGODB_URI is not configured.');
    process.exit(1);
  }
  await mongoose.connect(config.mongoUri, { dbName: config.mongoDbName });
  console.log(`Connected to ${redactMongoTarget(config.mongoUri, mongoose.connection.name)}`);
  const cloudinary = createCloudinaryService(config.cloudinary);
  const result = await purgeExpiredCloudinaryMedia({ cloudinary });
  console.log('Cleanup complete:', result);
  await mongoose.disconnect();
}

main().catch((err) => {
  console.error('Cleanup failed:', err.message);
  process.exit(1);
});

/**
 * Automated 30-day Cloudinary media retention cleanup.
 * Deletes expired assets from Cloudinary in batches, strips stale URLs/publicId refs
 * from linked EmergencyMessage docs (preserving alert text & altText), and removes MediaAsset records.
 */
import { MediaAsset, EmergencyMessage } from '../../models/index.js';

export async function purgeExpiredCloudinaryMedia({
  now = new Date(),
  batchSize = 50,
  mediaAssetModel = MediaAsset,
  emergencyMessageModel = EmergencyMessage,
  cloudinary,
} = {}) {
  const expired = await mediaAssetModel.find({ expiresAt: { $lte: now } }).limit(batchSize).lean();
  if (!expired.length) return { checked: 0, deleted: 0, freedBytes: 0, failed: 0 };

  let deleted = 0;
  let freedBytes = 0;
  let failed = 0;

  for (const asset of expired) {
    try {
      if (cloudinary?.configured) {
        const res = await cloudinary.deleteAsset(asset.publicId, asset.resourceType || 'image');
        if (!res.deleted) {
          failed += 1;
          continue;
        }
      }
      if (asset.alertId && asset.kind === 'hazard_photo') {
        await emergencyMessageModel.updateOne(
          { _id: asset.alertId, 'attachment.publicId': asset.publicId },
          {
            $set: {
              'attachment.publicId': null,
              'attachment.deletedAt': now,
            },
          },
        );
      }
      await mediaAssetModel.deleteOne({ _id: asset._id });
      deleted += 1;
      freedBytes += asset.bytes || 0;
    } catch {
      failed += 1;
    }
  }

  return { checked: expired.length, deleted, freedBytes, failed };
}

import { S3Client, GetObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3';
import { env }    from '../config/env.js';
import { logger } from '../utils/logger.js';

const s3Config = {
  region: env.AWS_REGION,
  credentials: {
    accessKeyId: env.AWS_ACCESS_KEY_ID,
    secretAccessKey: env.AWS_SECRET_ACCESS_KEY,
  }
};

if (env.S3_ENDPOINT) {
  s3Config.endpoint = env.S3_ENDPOINT;
  s3Config.forcePathStyle = true; // Required for MinIO
}

const s3 = new S3Client(s3Config);

/**
 * Download a file from S3 and return it as a Buffer.
 */
export async function downloadFromS3(s3Key) {
  try {
    const resp   = await s3.send(new GetObjectCommand({
      Bucket: env.S3_BUCKET_PRIMARY,
      Key:    s3Key,
    }));
    const chunks = [];
    for await (const chunk of resp.Body) chunks.push(chunk);
    return Buffer.concat(chunks);
  } catch (err) {
    logger.warn({ s3Key, err: err.message }, 'S3 download failed — returning empty buffer');
    return Buffer.alloc(0);
  }
}

/**
 * Upload a buffer to S3.
 */
export async function uploadToS3(s3Key, buffer, contentType = 'application/octet-stream') {
  await s3.send(new PutObjectCommand({
    Bucket:      env.S3_BUCKET_PRIMARY,
    Key:         s3Key,
    Body:        buffer,
    ContentType: contentType,
  }));
}

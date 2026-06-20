import { S3Client, PutObjectCommand, GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { env }    from '../config/env.js';
import { logger } from '../utils/logger.js';
import { PRESIGNED_URL_EXPIRY_SEC } from '../config/constants.js';

// ── Internal client (minio:9000) — used for backend S3 operations ────────────
const internalConfig = {
  region: env.AWS_REGION,
  credentials: {
    accessKeyId:     env.AWS_ACCESS_KEY_ID,
    secretAccessKey: env.AWS_SECRET_ACCESS_KEY,
  },
};
if (env.S3_ENDPOINT) {
  internalConfig.endpoint      = env.S3_ENDPOINT;
  internalConfig.forcePathStyle = true;
}
export const s3Internal = new S3Client(internalConfig);

// ── Public client (localhost:9000) — used ONLY for presigned URL generation ──
// The presigned URL's AWS signature includes the hostname, so we must sign
// with the same host the browser will actually send the request to.
const publicEndpoint = env.S3_PUBLIC_ENDPOINT || env.S3_ENDPOINT;
const publicConfig = {
  region: env.AWS_REGION,
  credentials: {
    accessKeyId:     env.AWS_ACCESS_KEY_ID,
    secretAccessKey: env.AWS_SECRET_ACCESS_KEY,
  },
};
if (publicEndpoint) {
  publicConfig.endpoint      = publicEndpoint;
  publicConfig.forcePathStyle = true;
}
const s3Public = new S3Client(publicConfig);

/**
 * Issue a presigned PUT URL for direct client → MinIO upload.
 * Signed with the PUBLIC endpoint so the browser's PUT request
 * matches the signature exactly (no host rewriting needed or done).
 */
export async function issuePresignedPutUrl(s3Key, mimeType) {
  const cmd = new PutObjectCommand({
    Bucket:      env.S3_BUCKET_PRIMARY,
    Key:         s3Key,
    ContentType: mimeType,
  });
  try {
    const url = await getSignedUrl(s3Public, cmd, { expiresIn: PRESIGNED_URL_EXPIRY_SEC });
    logger.debug({ s3Key }, 'Presigned PUT URL issued');
    return url;
  } catch (err) {
    logger.warn({ s3Key, err }, 'Presigned URL generation failed — returning placeholder');
    return `https://s3-placeholder.dev/${env.S3_BUCKET_PRIMARY}/${s3Key}?dev=true&expires=${PRESIGNED_URL_EXPIRY_SEC}`;
  }
}

/**
 * Issue a presigned GET URL for temporary file access.
 */
export async function issuePresignedGetUrl(s3Key, expiresIn = 300) {
  const cmd = new GetObjectCommand({
    Bucket: env.S3_BUCKET_PRIMARY,
    Key:    s3Key,
  });
  try {
    return await getSignedUrl(s3Public, cmd, { expiresIn });
  } catch (err) {
    logger.warn({ s3Key, err }, 'Presigned GET URL generation failed');
    return null;
  }
}

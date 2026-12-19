import { z } from 'zod';

const schema = z.object({
  NODE_ENV:              z.enum(['development', 'test', 'production']).default('development'),
  PORT:                  z.coerce.number().default(3000),

  DATABASE_URL:          z.string().url(),
  DATABASE_REPLICA_URL:  z.string().url().optional(),

  REDIS_CACHE_URL:       z.string().default('redis://localhost:6379/0'),
  REDIS_QUEUE_URL:       z.string().default('redis://localhost:6379/1'),

  JWT_SECRET:            z.string().min(32),
  JWT_REFRESH_SECRET:    z.string().min(32).optional(),
  JWT_ACCESS_EXPIRY:     z.string().default('15m'),
  JWT_REFRESH_EXPIRY:    z.string().default('7d'),

  AWS_REGION:            z.string().default('ap-south-1'),
  AWS_ACCESS_KEY_ID:     z.string().default('placeholder'),
  AWS_SECRET_ACCESS_KEY: z.string().default('placeholder'),
  S3_BUCKET_PRIMARY:     z.string().default('medichain-prescriptions'),
  S3_BUCKET_REPLICA:     z.string().optional(),
  S3_ENDPOINT:           z.string().optional(),
  S3_PUBLIC_ENDPOINT:    z.string().optional(), // Browser-accessible MinIO URL (differs from S3_ENDPOINT in Docker)

  ANTHROPIC_API_KEY:     z.string().optional(),
  OPENAI_API_KEY:        z.string().optional(),
  GEMINI_API_KEY:        z.string().optional(),
  HUGGINGFACE_API_KEY:   z.string().optional(),
  SARVAM_API_KEY:        z.string().optional(),
  OLLAMA_URL:            z.string().url().optional(),
  OLLAMA_MODEL:          z.string().optional(),

  PG_ENCRYPT_KEY:        z.string().min(32),
  ALLOWED_ORIGINS:       z.string().default('http://localhost:5173'),
});

let env;
try {
  env = schema.parse(process.env);
} catch (err) {
  console.error('❌  Invalid environment variables:\n', err.flatten().fieldErrors);
  process.exit(1);
}

export { env };

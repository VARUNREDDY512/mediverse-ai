import { z } from 'zod';
import { ALLOWED_MIME_TYPES, MAX_FILE_SIZE_BYTES } from '../../config/constants.js';

export const uploadUrlSchema = z.object({
  patientId:     z.string().uuid(),
  fileName:      z.string().min(1).max(255),
  mimeType:      z.enum(ALLOWED_MIME_TYPES),
  fileSizeBytes: z.number().int().min(1).max(MAX_FILE_SIZE_BYTES),
});

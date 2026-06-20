import { z } from 'zod';

export const createAdminSchema = z.object({
  email: z.string().email().max(254).toLowerCase(),
  password: z.string().min(10).max(128)
    .refine((p) => /[A-Z]/.test(p), 'Must contain uppercase')
    .refine((p) => /[0-9]/.test(p), 'Must contain a number'),
  fullName: z.string().min(2).max(120).trim(),
  phone: z.string().regex(/^\+?[0-9]{8,15}$/).optional(),
});

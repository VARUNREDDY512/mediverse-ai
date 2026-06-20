// ═══════════════════════════════════════════════════════════════
// auth.validation.js
// ═══════════════════════════════════════════════════════════════
import { z } from 'zod';

export const registerSchema = z.object({
  email:    z.string().email().max(254).toLowerCase(),
  password: z.string().min(10).max(128)
    .refine((p) => /[A-Z]/.test(p), 'Must contain uppercase')
    .refine((p) => /[0-9]/.test(p), 'Must contain a number'),
  fullName: z.string().min(2).max(120).trim(),
  role:     z.enum(['patient', 'doctor']),
  phone:    z.string().regex(/^\+?[0-9]{8,15}$/).optional(),
  // Doctor-only fields
  specialization:  z.string().max(100).optional(),
  licenseNumber:   z.string().max(100).optional(),
}).superRefine((data, ctx) => {
  if (data.role === 'doctor' && !data.specialization) {
    ctx.addIssue({ code: 'custom', path: ['specialization'], message: 'Required for doctors' });
  }
  if (data.role === 'doctor' && !data.licenseNumber) {
    ctx.addIssue({ code: 'custom', path: ['licenseNumber'], message: 'Required for doctors' });
  }
});

export const loginSchema = z.object({
  email:    z.string().email().toLowerCase(),
  password: z.string().min(1),
});

export const passwordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword:     z.string().min(10).max(128),
});

export const profileUpdateSchema = z.object({
  fullName: z.string().min(2).max(120).trim().optional(),
  phone: z.union([
    z.string().regex(/^\+?[0-9]{8,15}$/),
    z.literal(''),
  ]).optional().transform((value) => (value === '' ? null : value)),
});

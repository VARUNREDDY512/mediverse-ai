import { z } from 'zod';

export const requestSchema = z.object({
  patientId:     z.string().uuid(),
  reason:        z.string().min(10).max(500),
  appointmentId: z.string().uuid().optional(),
  expiresAt:     z.string().datetime().optional(),
});

export const approveSchema = z.object({
  expiresAt: z.string().datetime().optional(),
});

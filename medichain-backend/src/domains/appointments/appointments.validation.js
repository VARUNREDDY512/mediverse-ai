import { z } from 'zod';

export const bookSchema = z.object({
  doctorId:        z.string().uuid(),
  scheduledAt:     z.string().datetime(),
  durationMins:    z.number().int().min(15).max(120).default(30),
  appointmentType: z.enum(['in_person', 'teleconsult']).default('in_person'),
  reason:          z.string().min(5).max(500),
});

export const statusSchema = z.object({
  status:             z.enum(['confirmed', 'cancelled', 'completed', 'no_show']),
  cancellationReason: z.string().max(500).optional(),
});

export const listQuerySchema = z.object({
  status: z.enum(['pending','confirmed','completed','cancelled','no_show']).optional(),
  from:   z.string().datetime().optional(),
  to:     z.string().datetime().optional(),
  page:   z.coerce.number().int().min(1).default(1),
});

import { z } from 'zod';

export const searchSchema = z.object({
  specialization: z.string().max(100).optional(),
  name:           z.string().max(120).optional(),
  minRating:      z.coerce.number().min(0).max(5).optional(),
  page:           z.coerce.number().int().min(1).default(1),
  limit:          z.coerce.number().int().min(1).max(50).default(20),
});

export const ratingSchema = z.object({
  appointmentId: z.string().uuid(),
  rating:        z.number().int().min(1).max(5),
  review:        z.string().max(1000).optional(),
  isAnonymous:   z.boolean().default(false),
});

export const profileUpdateSchema = z.object({
  bio:                 z.string().max(2000).optional(),
  consultationFee:     z.number().min(0).optional(),
  yearsExperience:     z.number().int().min(0).max(60).optional(),
  hospitalAffiliation: z.string().max(200).optional(),
  availableFrom:       z.string().regex(/^\d{2}:\d{2}$/).optional(),
  availableTo:         z.string().regex(/^\d{2}:\d{2}$/).optional(),
  availableDays:       z.array(z.number().int().min(0).max(6)).max(7).optional(),
});

import { z } from 'zod';

const vitalsSchema = z.object({
  bloodPressure: z.string().max(20).optional(),
  heartRate:     z.number().int().min(20).max(300).optional(),
  temperature:   z.number().min(30).max(45).optional(),
  weight:        z.number().min(1).max(500).optional(),
  height:        z.number().min(30).max(300).optional(),
  oxygenSat:     z.number().min(50).max(100).optional(),
}).optional();

const medicationSchema = z.object({
  name:      z.string().min(1).max(200),
  dosage:    z.string().max(100),
  frequency: z.string().max(100),
  duration:  z.string().max(100).optional(),
  notes:     z.string().max(500).optional(),
});

export const versionSchema = z.object({
  expectedVersion: z.number().int().min(0),
  visitType:       z.enum(['initial', 'follow_up', 'emergency', 'teleconsult']),
  chiefComplaint:  z.string().max(500).optional(),
  isDraft:         z.boolean().default(false),
  data: z.object({
    diagnosis:    z.string().min(1).max(2000),
    symptoms:     z.array(z.string().max(200)).max(30).default([]),
    medications:  z.array(medicationSchema).max(50).default([]),
    notes:        z.string().max(10000).optional(),
    vitals:       vitalsSchema,
    followUpDate: z.string().datetime().optional(),
    icdCodes:     z.array(z.string().max(20)).max(20).optional(),
  }),
});

export const updateRecordSchema = z.object({
  bloodType:         z.enum(['A+','A-','B+','B-','AB+','AB-','O+','O-']).optional(),
  allergies:         z.array(z.string().max(200)).max(50).optional(),
  chronicConditions: z.array(z.string().max(200)).max(50).optional(),
});

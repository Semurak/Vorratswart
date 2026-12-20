import { z } from 'zod';
import { IdSchema, NameSchema } from './common.js';

export const LocationSchema = z.object({
  id: IdSchema,
  name: z.string(),
  isFrozen: z.boolean(),
  sortOrder: z.number().int(),
});
export type Location = z.infer<typeof LocationSchema>;

export const CreateLocationSchema = z.object({
  name: NameSchema,
  isFrozen: z.boolean().default(false),
  sortOrder: z.number().int().min(0).max(9999).default(100),
});
export type CreateLocationInput = z.input<typeof CreateLocationSchema>;

export const UpdateLocationSchema = CreateLocationSchema.partial();
export type UpdateLocationInput = z.input<typeof UpdateLocationSchema>;

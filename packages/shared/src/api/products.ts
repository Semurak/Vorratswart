import { z } from 'zod';
import { UNITS } from '../units.js';
import { IdSchema, NameSchema } from './common.js';

export const UnitSchema = z.enum(UNITS);

export const ProductSchema = z.object({
  id: IdSchema,
  name: z.string(),
  categoryId: IdSchema.nullable(),
  /** Typical shelf life in days. Used to suggest the best-before date when storing. */
  shelfLifeDays: z.number().int().nullable(),
  defaultUnit: UnitSchema,
  /** Name on the shopping list, if different. */
  shoppingName: z.string().nullable(),
  isArchived: z.boolean(),
});
export type Product = z.infer<typeof ProductSchema>;

export const CreateProductSchema = z.object({
  name: NameSchema,
  categoryId: IdSchema.nullable().optional(),
  shelfLifeDays: z.number().int().min(0).max(36500).nullable().optional(),
  defaultUnit: UnitSchema.default('portion'),
  shoppingName: NameSchema.nullable().optional(),
});
export type CreateProductInput = z.input<typeof CreateProductSchema>;

export const UpdateProductSchema = CreateProductSchema.partial().extend({
  isArchived: z.boolean().optional(),
});
export type UpdateProductInput = z.input<typeof UpdateProductSchema>;

export const ProductQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  includeArchived: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
});
export type ProductQuery = z.input<typeof ProductQuerySchema>;

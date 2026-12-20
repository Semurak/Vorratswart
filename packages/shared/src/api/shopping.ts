import { z } from 'zod';
import { IdSchema, NameSchema } from './common.js';
import { UnitSchema } from './products.js';

export const SHOPPING_STATUSES = ['open', 'done'] as const;
export const ShoppingStatusSchema = z.enum(SHOPPING_STATUSES);

/** State of the transfer to an external shopping list (currently Alexa). */
export const SYNC_STATUSES = ['pending', 'synced', 'failed', 'skipped'] as const;
export const SyncStatusSchema = z.enum(SYNC_STATUSES);
export type SyncStatus = z.infer<typeof SyncStatusSchema>;

export const ShoppingItemSchema = z.object({
  id: IdSchema,
  name: z.string(),
  quantity: z.number().nullable(),
  unit: UnitSchema.nullable(),
  productId: IdSchema.nullable(),
  status: ShoppingStatusSchema,
  source: z.enum(['manual', 'checkout']),
  sync: z.object({
    status: SyncStatusSchema.nullable(),
    error: z.string().nullable(),
    syncedAt: z.string().nullable(),
  }),
  createdAt: z.string(),
  doneAt: z.string().nullable(),
});
export type ShoppingItem = z.infer<typeof ShoppingItemSchema>;

export const AddShoppingItemSchema = z.object({
  name: NameSchema,
  quantity: z.number().positive().max(1_000_000).nullable().optional(),
  unit: UnitSchema.nullable().optional(),
  productId: IdSchema.nullable().optional(),
});
export type AddShoppingItemInput = z.input<typeof AddShoppingItemSchema>;

export const UpdateShoppingItemSchema = z.object({
  status: ShoppingStatusSchema.optional(),
  name: NameSchema.optional(),
});
export type UpdateShoppingItemInput = z.input<typeof UpdateShoppingItemSchema>;

export const ShoppingQuerySchema = z.object({
  status: ShoppingStatusSchema.optional(),
});
export type ShoppingQuery = z.input<typeof ShoppingQuerySchema>;

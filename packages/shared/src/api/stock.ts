import { z } from 'zod';
import { EXPIRY_STATES } from '../dates.js';
import { IdSchema, IsoDateSchema, NameSchema, NoteSchema } from './common.js';
import { UnitSchema } from './products.js';

export const STOCK_STATUSES = ['active', 'consumed', 'discarded'] as const;
export const StockStatusSchema = z.enum(STOCK_STATUSES);
export type StockStatus = z.infer<typeof StockStatusSchema>;

export const MOVEMENT_TYPES = ['stored', 'consumed', 'discarded', 'adjusted', 'moved'] as const;
export const MovementTypeSchema = z.enum(MOVEMENT_TYPES);
export type MovementType = z.infer<typeof MovementTypeSchema>;

const QuantitySchema = z.number().positive().max(1_000_000);

export const StockEntrySchema = z.object({
  id: IdSchema,
  containerId: IdSchema,
  containerName: z.string(),
  product: z.object({ id: IdSchema, name: z.string() }),
  quantity: z.number(),
  initialQuantity: z.number(),
  unit: UnitSchema,
  locationId: IdSchema.nullable(),
  locationName: z.string().nullable(),
  storedAt: IsoDateSchema,
  bestBefore: IsoDateSchema.nullable(),
  status: StockStatusSchema,
  closedAt: z.string().nullable(),
  note: z.string().nullable(),
  expiry: z.object({
    state: z.enum(EXPIRY_STATES),
    daysLeft: z.number().int().nullable(),
  }),
});
export type StockEntry = z.infer<typeof StockEntrySchema>;

export const MovementSchema = z.object({
  id: IdSchema,
  entryId: IdSchema,
  type: MovementTypeSchema,
  /** Quantity change: positive when storing, negative when taking out. */
  quantityDelta: z.number(),
  unit: UnitSchema,
  fromLocationId: IdSchema.nullable(),
  toLocationId: IdSchema.nullable(),
  createdAt: z.string(),
  revertedAt: z.string().nullable(),
  note: z.string().nullable(),
});
export type Movement = z.infer<typeof MovementSchema>;

export const StoreStockSchema = z
  .object({
    containerId: IdSchema,
    /** Existing product … */
    productId: IdSchema.optional(),
    /** … or a name; a missing product is created. */
    productName: NameSchema.optional(),
    quantity: QuantitySchema,
    unit: UnitSchema,
    locationId: IdSchema.nullable().optional(),
    /** Defaults to today. */
    storedAt: IsoDateSchema.optional(),
    /** If omitted, derived from the product shelf life. null = no best-before date. */
    bestBefore: IsoDateSchema.nullable().optional(),
    note: NoteSchema.optional(),
  })
  .refine((v) => v.productId !== undefined || v.productName !== undefined, {
    message: 'Provide productId or productName',
    path: ['productId'],
  });
export type StoreStockInput = z.input<typeof StoreStockSchema>;

export const CheckoutStockSchema = z.object({
  kind: z.enum(['consumed', 'discarded']),
  /** Put the product on the shopping list (and sync it to Alexa, if connected). */
  addToShoppingList: z.boolean().default(false),
  /** Name on the shopping list. Defaults to the product's shopping name or name. */
  shoppingName: NameSchema.optional(),
  /** Quantity taken out. If omitted, everything is checked out. */
  quantity: QuantitySchema.optional(),
  note: NoteSchema.optional(),
});
export type CheckoutStockInput = z.input<typeof CheckoutStockSchema>;

export const MoveStockSchema = z.object({
  locationId: IdSchema,
  /** New best-before date, e.g. when freezing. If omitted, the current one is kept. */
  bestBefore: IsoDateSchema.nullable().optional(),
});
export type MoveStockInput = z.input<typeof MoveStockSchema>;

export const CorrectStockSchema = z.object({
  quantity: QuantitySchema.optional(),
  unit: UnitSchema.optional(),
  storedAt: IsoDateSchema.optional(),
  bestBefore: IsoDateSchema.nullable().optional(),
  note: NoteSchema.nullable().optional(),
});
export type CorrectStockInput = z.input<typeof CorrectStockSchema>;

export const StockQuerySchema = z.object({
  status: StockStatusSchema.default('active'),
  locationId: IdSchema.optional(),
  containerId: IdSchema.optional(),
  limit: z.coerce.number().int().min(1).max(500).default(200),
});
export type StockQuery = z.input<typeof StockQuerySchema>;

export const StockSummarySchema = z.object({
  active: z.number().int(),
  expired: z.number().int(),
  dueSoon: z.number().int(),
  dueSoonDays: z.number().int(),
});
export type StockSummary = z.infer<typeof StockSummarySchema>;

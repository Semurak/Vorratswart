import { z } from 'zod';
import { IdSchema, IsoDateSchema } from './common.js';
import { UnitSchema } from './products.js';

export const STATS_PERIODS = [30, 90, 365] as const;
export type StatsPeriod = (typeof STATS_PERIODS)[number];

export const StatsQuerySchema = z.object({
  /** Length of the period in days, ending today. */
  days: z.coerce
    .number()
    .int()
    .refine((v): v is StatsPeriod => (STATS_PERIODS as readonly number[]).includes(v), {
      message: `Expected one of ${STATS_PERIODS.join(', ')}`,
    })
    .default(90),
});
export type StatsQuery = z.input<typeof StatsQuerySchema>;

export const StatsTotalsSchema = z.object({
  /** Entries stored in the period. */
  stored: z.number().int(),
  /** Entries emptied by eating them up. */
  consumed: z.number().int(),
  /** Entries thrown away. */
  discarded: z.number().int(),
  /** discarded / (consumed + discarded); null when nothing was closed. */
  wasteRate: z.number().nullable(),
  /** Average days between storing and closing an entry. */
  avgStorageDays: z.number().nullable(),
});
export type StatsTotals = z.infer<typeof StatsTotalsSchema>;

export const StatsWeekSchema = z.object({
  /** Monday of the week. */
  weekStart: IsoDateSchema,
  consumed: z.number().int(),
  discarded: z.number().int(),
});
export type StatsWeek = z.infer<typeof StatsWeekSchema>;

export const ProductStatsSchema = z.object({
  productId: IdSchema,
  name: z.string(),
  unit: UnitSchema,
  /** Quantity taken out as eaten in the period (partial checkouts included). */
  consumedQuantity: z.number(),
  discardedQuantity: z.number(),
  /** Entries of this product closed in the period. */
  closedEntries: z.number().int(),
  discardedEntries: z.number().int(),
  avgStorageDays: z.number().nullable(),
});
export type ProductStats = z.infer<typeof ProductStatsSchema>;

export const ProductReachSchema = z.object({
  productId: IdSchema,
  name: z.string(),
  unit: UnitSchema,
  /** Quantity currently in stock. */
  stockQuantity: z.number(),
  /** Average consumption per day in the period. */
  dailyUsage: z.number(),
  /** Days the stock lasts at that rate; null without consumption in the period. */
  daysLeft: z.number().int().nullable(),
});
export type ProductReach = z.infer<typeof ProductReachSchema>;

export const StockStatsSchema = z.object({
  from: IsoDateSchema,
  to: IsoDateSchema,
  days: z.number().int(),
  totals: StatsTotalsSchema,
  /** One bucket per week, oldest first, covering the whole period. */
  weeks: z.array(StatsWeekSchema),
  /** Most used products, busiest first. */
  products: z.array(ProductStatsSchema),
  /** Products in stock with their expected reach, shortest first. */
  reach: z.array(ProductReachSchema),
});
export type StockStats = z.infer<typeof StockStatsSchema>;

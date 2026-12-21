import { sql } from 'kysely';
import type { Executor } from '../../core/db/database.js';

/** Read-only queries over stock entries and movements for the statistics page. */
export class StatsRepository {
  constructor(private readonly db: Executor) {}

  /** Entries stored since `since` (movement time), excluding reverted ones. */
  storedSince(since: Date) {
    return this.db
      .selectFrom('stock_movement')
      .select(['stmv_stoc_id', 'stmv_created_at'])
      .where('stmv_type', '=', 'stored')
      .where('stmv_reverted_at', 'is', null)
      .where('stmv_created_at', '>=', since)
      .execute();
  }

  /** Entries that were emptied or thrown away since `since`. */
  closedSince(since: Date) {
    return this.db
      .selectFrom('stock_entry')
      .innerJoin('product', 'prod_id', 'stoc_prod_id')
      .select(['stoc_id', 'stoc_prod_id', 'prod_name', 'stoc_status', 'stoc_stored_at', 'stoc_closed_at'])
      .where('stoc_status', 'in', ['consumed', 'discarded'])
      .where('stoc_closed_at', '>=', since)
      .execute();
  }

  /** Quantities taken out since `since`, one row per movement. */
  checkoutsSince(since: Date) {
    return this.db
      .selectFrom('stock_movement')
      .innerJoin('stock_entry', 'stoc_id', 'stmv_stoc_id')
      .innerJoin('product', 'prod_id', 'stoc_prod_id')
      .select([
        'stmv_type',
        'stmv_quantity_delta',
        'stmv_unit',
        'stmv_created_at',
        'stoc_prod_id',
        'prod_name',
      ])
      .where('stmv_type', 'in', ['consumed', 'discarded'])
      .where('stmv_reverted_at', 'is', null)
      .where('stmv_created_at', '>=', since)
      .execute();
  }

  /** Current stock summed per product and unit. */
  activeStock() {
    return this.db
      .selectFrom('stock_entry')
      .innerJoin('product', 'prod_id', 'stoc_prod_id')
      .select((eb) => [
        'stoc_prod_id',
        'prod_name',
        'stoc_unit',
        eb.fn.sum<number>('stoc_quantity').as('quantity'),
      ])
      .where('stoc_status', '=', 'active')
      .groupBy(['stoc_prod_id', 'prod_name', 'stoc_unit'])
      .orderBy(sql`prod_name`)
      .execute();
  }
}

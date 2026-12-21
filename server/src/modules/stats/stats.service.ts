import type { StatsPeriod, StockStats } from '@vorratswart/shared/contracts';
import type { Clock } from '../../core/clock.js';
import type { Db } from '../../core/db/database.js';
import { computeStockStats } from './stats.calculator.js';
import { StatsRepository } from './stats.repository.js';

const DAY_MS = 86_400_000;

/** Consumption statistics derived from stock movements; no tables of its own. */
export class StatsService {
  constructor(
    private readonly db: Db,
    private readonly clock: Clock,
  ) {}

  async get(days: StatsPeriod): Promise<StockStats> {
    // One extra day covers the gap between UTC and the household time zone;
    // the calculator filters by local date.
    const since = new Date(this.clock.now().getTime() - (days + 1) * DAY_MS);
    const repo = new StatsRepository(this.db);
    const [stored, closed, checkouts, stock] = await Promise.all([
      repo.storedSince(since),
      repo.closedSince(since),
      repo.checkoutsSince(since),
      repo.activeStock(),
    ]);

    return computeStockStats(
      {
        stored: stored.map((r) => ({ createdAt: r.stmv_created_at })),
        closed: closed.flatMap((r) =>
          r.stoc_closed_at && r.stoc_status !== 'active'
            ? [
                {
                  productId: r.stoc_prod_id,
                  name: r.prod_name,
                  status: r.stoc_status,
                  storedAt: r.stoc_stored_at,
                  closedAt: r.stoc_closed_at,
                },
              ]
            : [],
        ),
        checkouts: checkouts.flatMap((r) =>
          r.stmv_type === 'consumed' || r.stmv_type === 'discarded'
            ? [
                {
                  productId: r.stoc_prod_id,
                  name: r.prod_name,
                  type: r.stmv_type,
                  quantityDelta: r.stmv_quantity_delta,
                  unit: r.stmv_unit,
                  createdAt: r.stmv_created_at,
                },
              ]
            : [],
        ),
        stock: stock.map((r) => ({
          productId: r.stoc_prod_id,
          name: r.prod_name,
          unit: r.stoc_unit,
          quantity: Number(r.quantity),
        })),
      },
      { today: this.clock.today(), days, dateOf: (instant) => this.clock.dateOf(instant) },
    );
  }
}

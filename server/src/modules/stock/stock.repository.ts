import { sql } from 'kysely';
import type { IsoDate, MovementType, StockStatus, Unit } from '@vorratswart/shared/contracts';
import type { Executor } from '../../core/db/database.js';
import type { StockEntryTable, StockMovementRow } from '../../core/db/schema.js';
import type { Updateable } from 'kysely';

/** Entry state stored with each movement, so the movement can be undone. */
export interface EntrySnapshot {
  quantity: number;
  unit: Unit;
  status: StockStatus;
  locationId: number | null;
  storedAt: IsoDate;
  bestBefore: IsoDate | null;
  note: string | null;
  closedAt: string | null;
}

export interface StockListFilter {
  status: StockStatus;
  locationId?: number | undefined;
  containerId?: number | undefined;
  containerIds?: number[] | undefined;
  limit?: number | undefined;
}

export class StockRepository {
  constructor(private readonly db: Executor) {}

  /** Entries joined with container, product and location names. */
  private entries() {
    return this.db
      .selectFrom('stock_entry')
      .innerJoin('container', 'cont_id', 'stoc_cont_id')
      .innerJoin('product', 'prod_id', 'stoc_prod_id')
      .leftJoin('location', 'loca_id', 'stoc_loca_id')
      .select([
        'stoc_id',
        'stoc_cont_id',
        'stoc_prod_id',
        'stoc_loca_id',
        'stoc_quantity',
        'stoc_initial_quantity',
        'stoc_unit',
        'stoc_stored_at',
        'stoc_best_before',
        'stoc_status',
        'stoc_closed_at',
        'stoc_note',
        'cont_name',
        'prod_name',
        'loca_name',
      ]);
  }

  list(filter: StockListFilter) {
    let query = this.entries().where('stoc_status', '=', filter.status);
    if (filter.locationId !== undefined) query = query.where('stoc_loca_id', '=', filter.locationId);
    if (filter.containerId !== undefined)
      query = query.where('stoc_cont_id', '=', filter.containerId);
    if (filter.containerIds !== undefined) {
      if (filter.containerIds.length === 0) return Promise.resolve([]);
      query = query.where('stoc_cont_id', 'in', filter.containerIds);
    }
    // Entries without best-before go last; otherwise the soonest first.
    return query
      .orderBy(sql`stoc_best_before IS NULL`)
      .orderBy('stoc_best_before')
      .orderBy('cont_name')
      .limit(filter.limit ?? 500)
      .execute();
  }

  findById(id: number) {
    return this.entries().where('stoc_id', '=', id).executeTakeFirst();
  }

  /** Locks the entry row for the rest of the transaction. */
  lockById(id: number) {
    return this.db
      .selectFrom('stock_entry')
      .selectAll()
      .where('stoc_id', '=', id)
      .forUpdate()
      .executeTakeFirst();
  }

  /** How many entries, active or closed, refer to a container or product. */
  async usage(ref: { containerId: number } | { productId: number }) {
    const query = this.db
      .selectFrom('stock_entry')
      .select((eb) => [
        eb.fn.countAll<number>().as('total'),
        eb.fn.sum<number>(sql`CASE WHEN stoc_status = 'active' THEN 1 ELSE 0 END`).as('active'),
      ]);
    const row = await ('containerId' in ref
      ? query.where('stoc_cont_id', '=', ref.containerId)
      : query.where('stoc_prod_id', '=', ref.productId)
    ).executeTakeFirstOrThrow();
    return { total: Number(row.total), active: Number(row.active ?? 0) };
  }

  async insert(values: {
    containerId: number;
    productId: number;
    locationId: number | null;
    quantity: number;
    unit: Unit;
    storedAt: IsoDate;
    bestBefore: IsoDate | null;
    note: string | null;
  }): Promise<number> {
    const result = await this.db
      .insertInto('stock_entry')
      .values({
        stoc_cont_id: values.containerId,
        stoc_prod_id: values.productId,
        stoc_loca_id: values.locationId,
        stoc_quantity: values.quantity,
        stoc_initial_quantity: values.quantity,
        stoc_unit: values.unit,
        stoc_stored_at: values.storedAt,
        stoc_best_before: values.bestBefore,
        stoc_status: 'active',
        stoc_note: values.note,
      })
      .executeTakeFirstOrThrow();
    return Number(result.insertId);
  }

  async update(id: number, values: Updateable<StockEntryTable>): Promise<void> {
    if (Object.keys(values).length === 0) return;
    await this.db.updateTable('stock_entry').set(values).where('stoc_id', '=', id).execute();
  }

  async insertMovement(values: {
    entryId: number;
    type: MovementType;
    quantityDelta: number;
    unit: Unit;
    fromLocationId?: number | null;
    toLocationId?: number | null;
    snapshot?: EntrySnapshot | null;
    note?: string | null;
  }): Promise<number> {
    const result = await this.db
      .insertInto('stock_movement')
      .values({
        stmv_stoc_id: values.entryId,
        stmv_type: values.type,
        stmv_quantity_delta: values.quantityDelta,
        stmv_unit: values.unit,
        stmv_from_loca_id: values.fromLocationId ?? null,
        stmv_to_loca_id: values.toLocationId ?? null,
        stmv_snapshot: values.snapshot ? JSON.stringify(values.snapshot) : null,
        stmv_note: values.note ?? null,
      })
      .executeTakeFirstOrThrow();
    return Number(result.insertId);
  }

  listMovements(entryId: number): Promise<StockMovementRow[]> {
    return this.db
      .selectFrom('stock_movement')
      .selectAll()
      .where('stmv_stoc_id', '=', entryId)
      .orderBy('stmv_id', 'desc')
      .execute();
  }

  /** Latest movement that has not been reverted yet. */
  lastOpenMovement(entryId: number): Promise<StockMovementRow | undefined> {
    return this.db
      .selectFrom('stock_movement')
      .selectAll()
      .where('stmv_stoc_id', '=', entryId)
      .where('stmv_reverted_at', 'is', null)
      .orderBy('stmv_id', 'desc')
      .limit(1)
      .executeTakeFirst();
  }

  async markReverted(movementId: number, at: Date): Promise<void> {
    await this.db
      .updateTable('stock_movement')
      .set({ stmv_reverted_at: at })
      .where('stmv_id', '=', movementId)
      .execute();
  }

  async summary(today: IsoDate, dueSoonUntil: IsoDate) {
    const row = await this.db
      .selectFrom('stock_entry')
      .where('stoc_status', '=', 'active')
      .select((eb) => [
        eb.fn.countAll<number>().as('active'),
        eb.fn
          .sum<number>(sql`CASE WHEN stoc_best_before < ${today} THEN 1 ELSE 0 END`)
          .as('expired'),
        eb.fn
          .sum<number>(
            sql`CASE WHEN stoc_best_before BETWEEN ${today} AND ${dueSoonUntil} THEN 1 ELSE 0 END`,
          )
          .as('dueSoon'),
      ])
      .executeTakeFirstOrThrow();
    return {
      active: Number(row.active),
      expired: Number(row.expired ?? 0),
      dueSoon: Number(row.dueSoon ?? 0),
    };
  }
}

export type StockEntryView = NonNullable<Awaited<ReturnType<StockRepository['findById']>>>;

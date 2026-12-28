import {
  ERROR_CODES,
  addDays,
  type CheckoutStockSchema,
  type CorrectStockSchema,
  type Movement,
  type MoveStockSchema,
  type StockEntry,
  type StockQuerySchema,
  type StockSummary,
  type StoreStockSchema,
} from '@vorratswart/shared/contracts';
import type { z } from 'zod';
import type { Clock } from '../../core/clock.js';
import type { Db, Executor } from '../../core/db/database.js';
import type { StockEntryRow } from '../../core/db/schema.js';
import {
  AppError,
  ConflictError,
  NotFoundError,
  ValidationError,
  isDuplicateKeyError,
} from '../../core/errors.js';
import { parseJson } from '../../core/json.js';
import { stripUndefined } from '../../core/object.js';
import { enqueueEvent } from '../../core/outbox.js';
import { ContainersRepository } from '../containers/containers.repository.js';
import { LocationsRepository } from '../locations/locations.repository.js';
import type { ProductsService } from '../products/products.service.js';
import { roundQuantity, toMovement, toSnapshot, toStockEntry } from './stock.mapper.js';
import { StockRepository, type EntrySnapshot } from './stock.repository.js';

export interface StockServiceOptions {
  dueSoonDays: number;
}

/**
 * What the stock module needs from a shopping list. Implemented by the shopping module and
 * injected in services.ts, so stock does not depend on it directly.
 */
export interface ShoppingListPort {
  /** Adds an item inside the caller's transaction. */
  addFromCheckout(
    db: Executor,
    item: { name: string; productId: number; entryId: number },
  ): Promise<void>;
}

/**
 * Stock bookings: store, check out (fully or partially), move, correct and undo.
 * Every change writes a movement with the previous state, so it can be undone and
 * consumption can be analysed later.
 */
export class StockService {
  constructor(
    private readonly db: Db,
    private readonly clock: Clock,
    private readonly products: ProductsService,
    private readonly shoppingList: ShoppingListPort,
    private readonly options: StockServiceOptions,
  ) {}

  async list(query: z.output<typeof StockQuerySchema>): Promise<StockEntry[]> {
    const rows = await new StockRepository(this.db).list(query);
    return this.map(rows);
  }

  /** Active entries of the given containers, keyed by container id. */
  async activeByContainer(containerIds: number[], db: Executor = this.db) {
    const rows = await new StockRepository(db).list({ status: 'active', containerIds });
    return new Map(this.map(rows).map((entry) => [entry.containerId, entry]));
  }

  async get(id: number, db: Executor = this.db): Promise<StockEntry> {
    const row = await new StockRepository(db).findById(id);
    if (!row) throw new NotFoundError('Stock entry', id);
    return this.map([row])[0]!;
  }

  async summary(): Promise<StockSummary> {
    const today = this.clock.today();
    const counts = await new StockRepository(this.db).summary(
      today,
      addDays(today, this.options.dueSoonDays),
    );
    return { ...counts, dueSoonDays: this.options.dueSoonDays };
  }

  async movements(id: number): Promise<Movement[]> {
    await this.get(id);
    const rows = await new StockRepository(this.db).listMovements(id);
    return rows.map(toMovement);
  }

  async store(input: z.output<typeof StoreStockSchema>): Promise<StockEntry> {
    const entryId = await this.db.transaction().execute(async (trx) => {
      const container = await new ContainersRepository(trx).lockById(input.containerId);
      if (!container) throw new NotFoundError('Container', input.containerId);
      if (container.cont_is_archived) {
        throw new ConflictError(`Container ${container.cont_id} is archived`);
      }

      const product =
        input.productId !== undefined
          ? await this.products.get(input.productId, trx)
          : await this.products.findOrCreate(trx, input.productName!, input.unit);

      const locationId =
        input.locationId === undefined ? container.cont_default_loca_id : input.locationId;
      if (locationId !== null) await this.requireLocation(trx, locationId);

      const storedAt = input.storedAt ?? this.clock.today();
      const bestBefore =
        input.bestBefore !== undefined
          ? input.bestBefore
          : product.shelfLifeDays !== null
            ? addDays(storedAt, product.shelfLifeDays)
            : null;

      const repo = new StockRepository(trx);
      let id: number;
      try {
        id = await repo.insert({
          containerId: container.cont_id,
          productId: product.id,
          locationId,
          quantity: roundQuantity(input.quantity),
          unit: input.unit,
          storedAt,
          bestBefore,
          note: input.note ?? null,
        });
      } catch (error) {
        if (isDuplicateKeyError(error)) {
          throw new ConflictError(
            `Container ${container.cont_id} already holds an active entry`,
            ERROR_CODES.containerOccupied,
          );
        }
        throw error;
      }

      await repo.insertMovement({
        entryId: id,
        type: 'stored',
        quantityDelta: roundQuantity(input.quantity),
        unit: input.unit,
        toLocationId: locationId,
      });
      await enqueueEvent(trx, 'stock.stored', {
        entryId: id,
        containerId: container.cont_id,
        productId: product.id,
        quantity: roundQuantity(input.quantity),
        unit: input.unit,
      });
      return id;
    });
    return this.get(entryId);
  }

  async checkout(id: number, input: z.output<typeof CheckoutStockSchema>): Promise<StockEntry> {
    await this.db.transaction().execute(async (trx) => {
      const repo = new StockRepository(trx);
      const entry = await this.lockActive(repo, id);

      const quantity = roundQuantity(input.quantity ?? entry.stoc_quantity);
      if (quantity > entry.stoc_quantity) {
        throw new ValidationError(
          `Cannot take out ${quantity}; only ${entry.stoc_quantity} left`,
        );
      }
      const remaining = roundQuantity(entry.stoc_quantity - quantity);
      const closed = remaining <= 0;
      const now = this.clock.now();

      await repo.update(id, {
        stoc_quantity: remaining,
        ...(closed ? { stoc_status: input.kind, stoc_closed_at: now } : {}),
      });
      await repo.insertMovement({
        entryId: id,
        type: input.kind,
        quantityDelta: -quantity,
        unit: entry.stoc_unit,
        fromLocationId: entry.stoc_loca_id,
        snapshot: toSnapshot(entry),
        note: input.note ?? null,
      });

      const product = await this.products.get(entry.stoc_prod_id, trx);
      if (input.addToShoppingList) {
        await this.shoppingList.addFromCheckout(trx, {
          name: input.shoppingName ?? product.shoppingName ?? product.name,
          productId: product.id,
          entryId: id,
        });
      }
      await enqueueEvent(trx, 'stock.checked_out', {
        entryId: id,
        containerId: entry.stoc_cont_id,
        productId: product.id,
        productName: product.shoppingName ?? product.name,
        kind: input.kind,
        quantity,
        unit: entry.stoc_unit,
        remainingQuantity: remaining,
        closed,
      });
    });
    return this.get(id);
  }

  async move(id: number, input: z.output<typeof MoveStockSchema>): Promise<StockEntry> {
    await this.db.transaction().execute(async (trx) => {
      const repo = new StockRepository(trx);
      const entry = await this.lockActive(repo, id);
      await this.requireLocation(trx, input.locationId);

      await repo.update(
        id,
        stripUndefined({ stoc_loca_id: input.locationId, stoc_best_before: input.bestBefore }),
      );
      await repo.insertMovement({
        entryId: id,
        type: 'moved',
        quantityDelta: 0,
        unit: entry.stoc_unit,
        fromLocationId: entry.stoc_loca_id,
        toLocationId: input.locationId,
        snapshot: toSnapshot(entry),
      });
    });
    return this.get(id);
  }

  async correct(id: number, input: z.output<typeof CorrectStockSchema>): Promise<StockEntry> {
    await this.db.transaction().execute(async (trx) => {
      const repo = new StockRepository(trx);
      const entry = await this.lockActive(repo, id);
      const quantity = input.quantity === undefined ? undefined : roundQuantity(input.quantity);

      await repo.update(
        id,
        stripUndefined({
          stoc_quantity: quantity,
          stoc_unit: input.unit,
          stoc_stored_at: input.storedAt,
          stoc_best_before: input.bestBefore,
          stoc_note: input.note,
        }),
      );
      await repo.insertMovement({
        entryId: id,
        type: 'adjusted',
        quantityDelta: quantity === undefined ? 0 : roundQuantity(quantity - entry.stoc_quantity),
        unit: input.unit ?? entry.stoc_unit,
        snapshot: toSnapshot(entry),
      });
    });
    return this.get(id);
  }

  /** Reverts the latest movement. Storing itself cannot be undone; use a correction instead. */
  async undo(id: number): Promise<StockEntry> {
    await this.db.transaction().execute(async (trx) => {
      const repo = new StockRepository(trx);
      const entry = await repo.lockById(id);
      if (!entry) throw new NotFoundError('Stock entry', id);

      const movement = await repo.lastOpenMovement(id);
      const snapshot = parseJson<EntrySnapshot | null>(movement?.stmv_snapshot, null);
      if (!movement || !snapshot) {
        throw new AppError(409, ERROR_CODES.nothingToUndo, 'Nothing to undo for this entry');
      }

      if (snapshot.status === 'active' && entry.stoc_status !== 'active') {
        const container = await new ContainersRepository(trx).lockById(entry.stoc_cont_id);
        if (!container || container.cont_is_archived) {
          throw new AppError(409, ERROR_CODES.nothingToUndo, 'The container has been deleted');
        }
      }

      try {
        await repo.update(id, {
          stoc_quantity: snapshot.quantity,
          stoc_unit: snapshot.unit,
          stoc_status: snapshot.status,
          stoc_loca_id: snapshot.locationId,
          stoc_stored_at: snapshot.storedAt,
          stoc_best_before: snapshot.bestBefore,
          stoc_note: snapshot.note,
          stoc_closed_at: snapshot.closedAt ? new Date(snapshot.closedAt) : null,
        });
      } catch (error) {
        if (isDuplicateKeyError(error)) {
          throw new ConflictError(
            'The container has been refilled in the meantime',
            ERROR_CODES.containerOccupied,
          );
        }
        throw error;
      }
      await repo.markReverted(movement.stmv_id, this.clock.now());
      await enqueueEvent(trx, 'stock.movement_reverted', {
        entryId: id,
        movementId: movement.stmv_id,
      });
    });
    return this.get(id);
  }

  private async lockActive(repo: StockRepository, id: number): Promise<StockEntryRow> {
    const entry = await repo.lockById(id);
    if (!entry) throw new NotFoundError('Stock entry', id);
    if (entry.stoc_status !== 'active') {
      throw new ConflictError(`Stock entry ${id} is already closed`, ERROR_CODES.entryClosed);
    }
    return entry;
  }

  private async requireLocation(db: Executor, id: number): Promise<void> {
    const location = await new LocationsRepository(db).findById(id);
    if (!location) throw new NotFoundError('Location', id);
  }

  private map(rows: Parameters<typeof toStockEntry>[0][]): StockEntry[] {
    const today = this.clock.today();
    return rows.map((row) => toStockEntry(row, today, this.options.dueSoonDays));
  }
}

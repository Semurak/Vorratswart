import type {
  AddShoppingItemSchema,
  ShoppingItem,
  ShoppingQuerySchema,
  SyncStatus,
  Unit,
  UpdateShoppingItemSchema,
} from '@vorratswart/shared/contracts';
import type { z } from 'zod';
import type { Clock } from '../../core/clock.js';
import type { Db, Executor } from '../../core/db/database.js';
import type { ShoppingItemRow } from '../../core/db/schema.js';
import { NotFoundError } from '../../core/errors.js';
import { toIsoString } from '../../core/json.js';
import { enqueueEvent } from '../../core/outbox.js';
import type { ShoppingListPort } from '../stock/stock.service.js';
import { ShoppingRepository } from './shopping.repository.js';

export function toShoppingItem(row: ShoppingItemRow): ShoppingItem {
  return {
    id: row.shop_id,
    name: row.shop_name,
    quantity: row.shop_quantity,
    unit: row.shop_unit,
    productId: row.shop_prod_id,
    status: row.shop_status,
    source: row.shop_source,
    sync: {
      status: row.shop_sync_status,
      error: row.shop_sync_error,
      syncedAt: toIsoString(row.shop_synced_at),
    },
    createdAt: row.shop_created_at.toISOString(),
    doneAt: toIsoString(row.shop_done_at),
  };
}

interface NewItem {
  name: string;
  quantity?: number | null | undefined;
  unit?: Unit | null | undefined;
  productId?: number | null | undefined;
  entryId?: number | null | undefined;
  source: 'manual' | 'checkout';
}

/**
 * Vorratswart's own shopping list. New items emit `shopping.item_added`, which integrations
 * (Alexa) pick up from the outbox. The list works without any integration.
 */
export class ShoppingService implements ShoppingListPort {
  constructor(
    private readonly db: Db,
    private readonly clock: Clock,
  ) {}

  async list(query: z.output<typeof ShoppingQuerySchema>): Promise<ShoppingItem[]> {
    const rows = await new ShoppingRepository(this.db).list(query.status);
    return rows.map(toShoppingItem);
  }

  async get(id: number, db: Executor = this.db): Promise<ShoppingItem> {
    const row = await new ShoppingRepository(db).findById(id);
    if (!row) throw new NotFoundError('Shopping item', id);
    return toShoppingItem(row);
  }

  async add(input: z.output<typeof AddShoppingItemSchema>): Promise<ShoppingItem> {
    const id = await this.db
      .transaction()
      .execute((trx) => this.addItem(trx, { ...input, source: 'manual' }));
    return this.get(id);
  }

  /** Called by the stock module inside the checkout transaction. */
  async addFromCheckout(
    db: Executor,
    item: { name: string; productId: number; entryId: number },
  ): Promise<void> {
    await this.addItem(db, { ...item, source: 'checkout' });
  }

  async update(id: number, input: z.output<typeof UpdateShoppingItemSchema>): Promise<ShoppingItem> {
    const repo = new ShoppingRepository(this.db);
    const item = await this.get(id);
    await repo.update(id, {
      ...(input.name !== undefined ? { shop_name: input.name } : {}),
      ...(input.status !== undefined && input.status !== item.status
        ? {
            shop_status: input.status,
            shop_done_at: input.status === 'done' ? this.clock.now() : null,
          }
        : {}),
    });
    return this.get(id);
  }

  async remove(id: number): Promise<void> {
    await this.get(id);
    await new ShoppingRepository(this.db).delete(id);
  }

  /** Sends an item to the integrations again, e.g. after a failed Alexa sync. */
  async resync(id: number): Promise<ShoppingItem> {
    await this.db.transaction().execute(async (trx) => {
      const item = await this.get(id, trx);
      await new ShoppingRepository(trx).update(id, { shop_sync_status: 'pending', shop_sync_error: null });
      await enqueueEvent(trx, 'shopping.item_added', { itemId: id, name: item.name });
    });
    return this.get(id);
  }

  /** Records the result of an integration sync. */
  async markSync(id: number, status: SyncStatus, error: string | null = null): Promise<void> {
    await new ShoppingRepository(this.db).update(id, {
      shop_sync_status: status,
      shop_sync_error: error ? error.slice(0, 1000) : null,
      ...(status === 'synced' ? { shop_synced_at: this.clock.now() } : {}),
    });
  }

  /** Adds an item unless an open item with the same name exists. Returns the item id. */
  private async addItem(db: Executor, item: NewItem): Promise<number> {
    const repo = new ShoppingRepository(db);
    const existing = await repo.findOpenByName(item.name);
    if (existing) return existing.shop_id;

    const id = await repo.insert({
      name: item.name,
      quantity: item.quantity ?? null,
      unit: item.unit ?? null,
      productId: item.productId ?? null,
      entryId: item.entryId ?? null,
      source: item.source,
    });
    await enqueueEvent(db, 'shopping.item_added', { itemId: id, name: item.name });
    return id;
  }
}

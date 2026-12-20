import type { Updateable } from 'kysely';
import type { Executor } from '../../core/db/database.js';
import type { ShoppingItemRow, ShoppingItemTable } from '../../core/db/schema.js';

const DONE_LIMIT = 50;

export class ShoppingRepository {
  constructor(private readonly db: Executor) {}

  /** Open items newest first, then the most recently completed ones. */
  async list(status?: 'open' | 'done'): Promise<ShoppingItemRow[]> {
    const open =
      status === 'done'
        ? []
        : await this.db
            .selectFrom('shopping_item')
            .selectAll()
            .where('shop_status', '=', 'open')
            .orderBy('shop_created_at', 'desc')
            .execute();
    const done =
      status === 'open'
        ? []
        : await this.db
            .selectFrom('shopping_item')
            .selectAll()
            .where('shop_status', '=', 'done')
            .orderBy('shop_done_at', 'desc')
            .limit(DONE_LIMIT)
            .execute();
    return [...open, ...done];
  }

  findById(id: number): Promise<ShoppingItemRow | undefined> {
    return this.db
      .selectFrom('shopping_item')
      .selectAll()
      .where('shop_id', '=', id)
      .executeTakeFirst();
  }

  /** Open item with the same name (case-insensitive through the collation). */
  findOpenByName(name: string): Promise<ShoppingItemRow | undefined> {
    return this.db
      .selectFrom('shopping_item')
      .selectAll()
      .where('shop_status', '=', 'open')
      .where('shop_name', '=', name)
      .forUpdate()
      .executeTakeFirst();
  }

  async insert(values: {
    name: string;
    quantity: number | null;
    unit: ShoppingItemRow['shop_unit'];
    productId: number | null;
    entryId: number | null;
    source: 'manual' | 'checkout';
  }): Promise<number> {
    const result = await this.db
      .insertInto('shopping_item')
      .values({
        shop_name: values.name,
        shop_quantity: values.quantity,
        shop_unit: values.unit,
        shop_prod_id: values.productId,
        shop_stoc_id: values.entryId,
        shop_source: values.source,
        shop_sync_status: 'pending',
      })
      .executeTakeFirstOrThrow();
    return Number(result.insertId);
  }

  async update(id: number, values: Updateable<ShoppingItemTable>): Promise<void> {
    if (Object.keys(values).length === 0) return;
    await this.db.updateTable('shopping_item').set(values).where('shop_id', '=', id).execute();
  }

  async delete(id: number): Promise<void> {
    await this.db.deleteFrom('shopping_item').where('shop_id', '=', id).execute();
  }
}

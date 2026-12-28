import type { Executor } from '../../core/db/database.js';
import type { NewProductRow, ProductRow, ProductUpdate } from '../../core/db/schema.js';

export class ProductsRepository {
  constructor(private readonly db: Executor) {}

  list(filter: { q?: string; includeArchived?: boolean }): Promise<ProductRow[]> {
    let query = this.db.selectFrom('product').selectAll();
    if (!filter.includeArchived) query = query.where('prod_is_archived', '=', false);
    if (filter.q) {
      const escaped = filter.q.replace(/[\\%_]/g, (c) => `\\${c}`);
      query = query.where('prod_name', 'like', `%${escaped}%`);
    }
    return query.orderBy('prod_name').limit(500).execute();
  }

  findById(id: number): Promise<ProductRow | undefined> {
    return this.db.selectFrom('product').selectAll().where('prod_id', '=', id).executeTakeFirst();
  }

  /** Case-insensitive through the table collation. */
  findByName(name: string): Promise<ProductRow | undefined> {
    return this.db
      .selectFrom('product')
      .selectAll()
      .where('prod_name', '=', name)
      .executeTakeFirst();
  }

  async insert(values: NewProductRow): Promise<number> {
    const result = await this.db.insertInto('product').values(values).executeTakeFirstOrThrow();
    return Number(result.insertId);
  }

  lockById(id: number): Promise<ProductRow | undefined> {
    return this.db
      .selectFrom('product')
      .selectAll()
      .where('prod_id', '=', id)
      .forUpdate()
      .executeTakeFirst();
  }

  async delete(id: number): Promise<void> {
    await this.db.deleteFrom('product').where('prod_id', '=', id).execute();
  }

  async update(id: number, values: ProductUpdate): Promise<void> {
    if (Object.keys(values).length === 0) return;
    await this.db.updateTable('product').set(values).where('prod_id', '=', id).execute();
  }

  /** Locks the row so concurrent "find or create" calls cannot both insert. */
  findByNameForUpdate(name: string): Promise<ProductRow | undefined> {
    return this.db
      .selectFrom('product')
      .selectAll()
      .where('prod_name', '=', name)
      .forUpdate()
      .executeTakeFirst();
  }
}

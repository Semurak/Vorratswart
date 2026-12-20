import type {
  CreateProductSchema,
  Product,
  ProductQuerySchema,
  Unit,
  UpdateProductSchema,
} from '@vorratswart/shared/contracts';
import type { z } from 'zod';
import type { Db, Executor } from '../../core/db/database.js';
import type { ProductRow, ProductUpdate } from '../../core/db/schema.js';
import { ConflictError, NotFoundError, isDuplicateKeyError } from '../../core/errors.js';
import { stripUndefined } from '../../core/object.js';
import { ProductsRepository } from './products.repository.js';

export function toProduct(row: ProductRow): Product {
  return {
    id: row.prod_id,
    name: row.prod_name,
    categoryId: row.prod_cate_id,
    shelfLifeDays: row.prod_shelf_life_days,
    defaultUnit: row.prod_default_unit,
    shoppingName: row.prod_shopping_name,
    isArchived: row.prod_is_archived,
  };
}

export class ProductsService {
  constructor(private readonly db: Db) {}

  async list(query: z.output<typeof ProductQuerySchema>): Promise<Product[]> {
    const rows = await new ProductsRepository(this.db).list(query);
    return rows.map(toProduct);
  }

  async get(id: number, db: Executor = this.db): Promise<Product> {
    const row = await new ProductsRepository(db).findById(id);
    if (!row) throw new NotFoundError('Product', id);
    return toProduct(row);
  }

  async create(input: z.output<typeof CreateProductSchema>): Promise<Product> {
    try {
      const id = await new ProductsRepository(this.db).insert({
        prod_name: input.name,
        prod_cate_id: input.categoryId ?? null,
        prod_shelf_life_days: input.shelfLifeDays ?? null,
        prod_default_unit: input.defaultUnit,
        prod_shopping_name: input.shoppingName ?? null,
      });
      return this.get(id);
    } catch (error) {
      if (isDuplicateKeyError(error)) throw new ConflictError(`Product "${input.name}" exists`);
      throw error;
    }
  }

  async update(id: number, input: z.output<typeof UpdateProductSchema>): Promise<Product> {
    await this.get(id);
    const values: ProductUpdate = {
      prod_name: input.name,
      prod_cate_id: input.categoryId,
      prod_shelf_life_days: input.shelfLifeDays,
      prod_default_unit: input.defaultUnit,
      prod_shopping_name: input.shoppingName,
      prod_is_archived: input.isArchived,
    };
    try {
      await new ProductsRepository(this.db).update(id, stripUndefined(values));
    } catch (error) {
      if (isDuplicateKeyError(error)) throw new ConflictError(`Product "${input.name}" exists`);
      throw error;
    }
    return this.get(id);
  }

  /**
   * Returns the product with this name or creates it. Runs inside the caller's transaction.
   * An archived product is reactivated, because the user just used it again.
   */
  async findOrCreate(db: Executor, name: string, defaultUnit: Unit): Promise<Product> {
    const repo = new ProductsRepository(db);
    const existing = await repo.findByNameForUpdate(name);
    if (existing) {
      if (existing.prod_is_archived) await repo.update(existing.prod_id, { prod_is_archived: false });
      return toProduct({ ...existing, prod_is_archived: false });
    }
    const id = await repo.insert({ prod_name: name, prod_default_unit: defaultUnit });
    return this.get(id, db);
  }
}


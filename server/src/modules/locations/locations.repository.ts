import type { Executor } from '../../core/db/database.js';
import type { LocationRow } from '../../core/db/schema.js';

export class LocationsRepository {
  constructor(private readonly db: Executor) {}

  list(): Promise<LocationRow[]> {
    return this.db
      .selectFrom('location')
      .selectAll()
      .orderBy('loca_sort_order')
      .orderBy('loca_name')
      .execute();
  }

  findById(id: number): Promise<LocationRow | undefined> {
    return this.db.selectFrom('location').selectAll().where('loca_id', '=', id).executeTakeFirst();
  }

  async insert(values: { name: string; isFrozen: boolean; sortOrder: number }): Promise<number> {
    const result = await this.db
      .insertInto('location')
      .values({
        loca_name: values.name,
        loca_is_frozen: values.isFrozen,
        loca_sort_order: values.sortOrder,
      })
      .executeTakeFirstOrThrow();
    return Number(result.insertId);
  }

  async update(
    id: number,
    values: Partial<{ name: string; isFrozen: boolean; sortOrder: number }>,
  ): Promise<void> {
    if (Object.keys(values).length === 0) return;
    await this.db
      .updateTable('location')
      .set({
        loca_name: values.name,
        loca_is_frozen: values.isFrozen,
        loca_sort_order: values.sortOrder,
      })
      .where('loca_id', '=', id)
      .execute();
  }
}

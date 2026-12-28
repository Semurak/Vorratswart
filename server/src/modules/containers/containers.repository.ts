import type { Updateable } from 'kysely';
import type { CodeType } from '@vorratswart/shared/contracts';
import type { Executor } from '../../core/db/database.js';
import type { ContainerCodeRow, ContainerRow, ContainerTable } from '../../core/db/schema.js';

export class ContainersRepository {
  constructor(private readonly db: Executor) {}

  list(filter: { includeArchived?: boolean | undefined }): Promise<ContainerRow[]> {
    let query = this.db.selectFrom('container').selectAll();
    if (!filter.includeArchived) query = query.where('cont_is_archived', '=', false);
    return query.orderBy('cont_name').execute();
  }

  findById(id: number): Promise<ContainerRow | undefined> {
    return this.db.selectFrom('container').selectAll().where('cont_id', '=', id).executeTakeFirst();
  }

  /** Locks the container row, so it cannot be filled and deleted at the same time. */
  lockById(id: number): Promise<ContainerRow | undefined> {
    return this.db
      .selectFrom('container')
      .selectAll()
      .where('cont_id', '=', id)
      .forUpdate()
      .executeTakeFirst();
  }

  async insert(values: {
    name: string;
    size: string | null;
    defaultLocationId: number | null;
    note: string | null;
  }): Promise<number> {
    const result = await this.db
      .insertInto('container')
      .values({
        cont_name: values.name,
        cont_size: values.size,
        cont_default_loca_id: values.defaultLocationId,
        cont_note: values.note,
      })
      .executeTakeFirstOrThrow();
    return Number(result.insertId);
  }

  async update(id: number, values: Updateable<ContainerTable>): Promise<void> {
    if (Object.keys(values).length === 0) return;
    await this.db.updateTable('container').set(values).where('cont_id', '=', id).execute();
  }

  codesFor(containerIds: number[]): Promise<ContainerCodeRow[]> {
    if (containerIds.length === 0) return Promise.resolve([]);
    return this.db
      .selectFrom('container_code')
      .selectAll()
      .where('ccod_cont_id', 'in', containerIds)
      .orderBy('ccod_id')
      .execute();
  }

  findCode(type: CodeType, value: string): Promise<ContainerCodeRow | undefined> {
    return this.db
      .selectFrom('container_code')
      .selectAll()
      .where('ccod_type', '=', type)
      .where('ccod_value', '=', value)
      .executeTakeFirst();
  }

  findCodeById(containerId: number, codeId: number): Promise<ContainerCodeRow | undefined> {
    return this.db
      .selectFrom('container_code')
      .selectAll()
      .where('ccod_cont_id', '=', containerId)
      .where('ccod_id', '=', codeId)
      .executeTakeFirst();
  }

  async insertCode(values: {
    containerId: number;
    type: CodeType;
    value: string;
    meta: Record<string, string>;
  }): Promise<number> {
    const result = await this.db
      .insertInto('container_code')
      .values({
        ccod_cont_id: values.containerId,
        ccod_type: values.type,
        ccod_value: values.value,
        ccod_meta: JSON.stringify(values.meta),
      })
      .executeTakeFirstOrThrow();
    return Number(result.insertId);
  }

  /** Deletes the container; its codes go with it (cascade). */
  async delete(id: number): Promise<void> {
    await this.db.deleteFrom('container').where('cont_id', '=', id).execute();
  }

  async deleteCodesOf(containerId: number): Promise<void> {
    await this.db.deleteFrom('container_code').where('ccod_cont_id', '=', containerId).execute();
  }

  async deleteCode(codeId: number): Promise<void> {
    await this.db.deleteFrom('container_code').where('ccod_id', '=', codeId).execute();
  }
}

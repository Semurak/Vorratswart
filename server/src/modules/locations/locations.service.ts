import type { CreateLocationSchema, Location, UpdateLocationSchema } from '@vorratswart/shared/contracts';
import type { z } from 'zod';
import type { Db } from '../../core/db/database.js';
import type { LocationRow } from '../../core/db/schema.js';
import { ConflictError, NotFoundError, isDuplicateKeyError } from '../../core/errors.js';
import { LocationsRepository } from './locations.repository.js';

export function toLocation(row: LocationRow): Location {
  return {
    id: row.loca_id,
    name: row.loca_name,
    isFrozen: row.loca_is_frozen,
    sortOrder: row.loca_sort_order,
  };
}

export class LocationsService {
  constructor(private readonly db: Db) {}

  async list(): Promise<Location[]> {
    const rows = await new LocationsRepository(this.db).list();
    return rows.map(toLocation);
  }

  async get(id: number): Promise<Location> {
    const row = await new LocationsRepository(this.db).findById(id);
    if (!row) throw new NotFoundError('Location', id);
    return toLocation(row);
  }

  async create(input: z.output<typeof CreateLocationSchema>): Promise<Location> {
    try {
      const id = await new LocationsRepository(this.db).insert(input);
      return this.get(id);
    } catch (error) {
      if (isDuplicateKeyError(error)) throw new ConflictError(`Location "${input.name}" exists`);
      throw error;
    }
  }

  async update(id: number, input: z.output<typeof UpdateLocationSchema>): Promise<Location> {
    await this.get(id);
    try {
      await new LocationsRepository(this.db).update(id, input);
    } catch (error) {
      if (isDuplicateKeyError(error)) throw new ConflictError(`Location "${input.name}" exists`);
      throw error;
    }
    return this.get(id);
  }
}

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import type { Container, Product, StockEntry } from '@vorratswart/shared/contracts';
import type { Db } from '../../src/core/db/database.js';
import { createTestApp, createTestDatabase, hasTestDatabase, resetDatabase } from '../helpers.js';

const CODES = [{ type: 'zwilling', value: '1EC0' }];

describe.skipIf(!hasTestDatabase)('deleting containers and products (MariaDB)', () => {
  let db: Db;
  let app: FastifyInstance;

  beforeAll(async () => {
    db = createTestDatabase();
    ({ app } = await createTestApp(db));
  });

  beforeEach(async () => {
    await resetDatabase(db);
  });

  afterAll(async () => {
    await app?.close();
    await db?.destroy();
  });

  async function call<T = { error: { code: string } }>(
    method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
    url: string,
    payload?: object,
  ) {
    const response = await app.inject({ method, url: `/api/v1${url}`, payload });
    return { status: response.statusCode, body: response.json() as T };
  }

  const createContainer = async () =>
    (await call<Container>('POST', '/containers', { name: 'Dose', codes: CODES })).body;

  const store = async (containerId: number) =>
    (
      await call<StockEntry>('POST', '/stock', {
        containerId,
        productName: 'Gulasch',
        quantity: 2,
        unit: 'portion',
      })
    ).body;

  it('renames a container', async () => {
    const { id } = await createContainer();
    const renamed = await call<Container>('PATCH', `/containers/${id}`, { name: 'Dose groß' });
    expect(renamed.body).toMatchObject({ name: 'Dose groß', codes: expect.any(Array) });
  });

  it('removes an unused container completely and frees its codes', async () => {
    const { id } = await createContainer();
    expect(await call('DELETE', `/containers/${id}`)).toEqual({
      status: 200,
      body: { result: 'deleted' },
    });
    expect((await call('GET', `/containers/${id}`)).status).toBe(404);
    expect((await call('POST', '/containers', { name: 'Neu', codes: CODES })).status).toBe(201);
  });

  it('keeps the history of a used container but hides it and frees its codes', async () => {
    const { id } = await createContainer();
    const entry = await store(id);

    const occupied = await call('DELETE', `/containers/${id}`);
    expect(occupied.status).toBe(409);
    expect(occupied.body.error.code).toBe('CONTAINER_OCCUPIED');

    await call('POST', `/stock/${entry.id}/checkout`, { kind: 'consumed' });
    expect((await call('DELETE', `/containers/${id}`)).body).toEqual({ result: 'archived' });

    expect((await call<Container[]>('GET', '/containers')).body).toEqual([]);
    expect((await call('GET', `/containers/${id}`)).status).toBe(404);
    expect((await call('DELETE', `/containers/${id}`)).status).toBe(404);
    expect((await call('POST', '/containers', { name: 'Neu', codes: CODES })).status).toBe(201);
    expect((await call<StockEntry>('GET', `/stock/${entry.id}`)).body.containerName).toBe('Dose');

    // The checkout cannot be undone into a deleted container
    const undo = await call('POST', `/stock/${entry.id}/undo`);
    expect(undo.body).toEqual({
      error: { code: 'NOTHING_TO_UNDO', message: 'The container has been deleted' },
    });
  });

  it('deletes unused products, protects stocked ones and archives used ones', async () => {
    const unused = (await call<Product>('POST', '/products', { name: 'Tippfehler' })).body;
    expect((await call('DELETE', `/products/${unused.id}`)).body).toEqual({ result: 'deleted' });

    const entry = await store((await createContainer()).id);
    const url = `/products/${entry.product.id}`;
    expect((await call('DELETE', url)).body.error.code).toBe('PRODUCT_IN_STOCK');

    await call('POST', `/stock/${entry.id}/checkout`, { kind: 'consumed' });
    expect((await call('DELETE', url)).body).toEqual({ result: 'archived' });
    expect((await call<Product[]>('GET', '/products')).body).toEqual([]);

    // Creating it again brings the archived product back with the new values
    const again = await call<Product>('POST', '/products', { name: 'Gulasch', shelfLifeDays: 90 });
    expect(again.status).toBe(201);
    expect(again.body).toMatchObject({ id: entry.product.id, shelfLifeDays: 90, isArchived: false });
    expect((await call('POST', '/products', { name: 'Gulasch' })).status).toBe(409);
  });
});

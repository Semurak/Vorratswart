import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import type { Container, StockEntry, StockStats } from '@vorratswart/shared/contracts';
import { systemClock } from '../../src/core/clock.js';
import type { Db } from '../../src/core/db/database.js';
import { createTestApp, createTestDatabase, hasTestDatabase, resetDatabase } from '../helpers.js';

describe.skipIf(!hasTestDatabase)('statistics (MariaDB)', () => {
  let db: Db;
  let app: FastifyInstance;

  beforeAll(async () => {
    db = createTestDatabase();
    // Movement timestamps come from the database clock, so the app uses the real time too.
    ({ app } = await createTestApp(db, systemClock('Europe/Berlin')));
  });

  beforeEach(async () => {
    await resetDatabase(db);
  });

  afterAll(async () => {
    await app?.close();
    await db?.destroy();
  });

  async function call<T>(method: 'GET' | 'POST', url: string, payload?: object) {
    const response = await app.inject({ method, url: `/api/v1${url}`, payload });
    return { status: response.statusCode, body: response.json() as T };
  }

  async function store(name: string, productName: string, quantity: number): Promise<StockEntry> {
    const container = await call<Container>('POST', '/containers', { name });
    const entry = await call<StockEntry>('POST', '/stock', {
      containerId: container.body.id,
      productName,
      quantity,
      unit: 'portion',
    });
    expect(entry.status).toBe(201);
    return entry.body;
  }

  it('aggregates checkouts, waste and reach from the movements', async () => {
    const gulasch = await store('Box 1', 'Gulasch', 4);
    await store('Box 2', 'Gulasch', 3);
    const soup = await store('Box 3', 'Suppe', 2);

    await call('POST', `/stock/${gulasch.id}/checkout`, { kind: 'consumed', quantity: 1 });
    await call('POST', `/stock/${gulasch.id}/checkout`, { kind: 'consumed' });
    await call('POST', `/stock/${soup.id}/checkout`, { kind: 'discarded' });

    const { status, body } = await call<StockStats>('GET', '/stats?days=30');
    expect(status).toBe(200);
    expect(body.totals).toEqual({
      stored: 3,
      consumed: 1,
      discarded: 1,
      wasteRate: 0.5,
      avgStorageDays: 0,
    });
    expect(body.products[0]).toMatchObject({
      name: 'Gulasch',
      consumedQuantity: 4,
      closedEntries: 1,
    });
    // 3 portions left, 4 eaten in 30 days
    expect(body.reach).toEqual([
      expect.objectContaining({ name: 'Gulasch', stockQuantity: 3, daysLeft: 22 }),
    ]);
  });

  it('rejects an unsupported period', async () => {
    const { status } = await call('GET', '/stats?days=7');
    expect(status).toBe(400);
  });
});

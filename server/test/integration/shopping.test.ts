import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { sql } from 'kysely';
import { fixedClock } from '../../src/core/clock.js';
import { silentLogger } from '../../src/core/logger.js';
import { OutboxWorker } from '../../src/core/outbox.js';
import type { Container, ShoppingItem, StockEntry } from '@vorratswart/shared/contracts';
import type { Db } from '../../src/core/db/database.js';
import type { AppServices } from '../../src/services.js';
import type { FakeAlexaGateway } from '../fake-alexa.js';
import { createTestApp, createTestDatabase, hasTestDatabase, resetDatabase } from '../helpers.js';

describe.skipIf(!hasTestDatabase)('shopping list and settings (MariaDB)', () => {
  let db: Db;
  let app: FastifyInstance;
  let services: AppServices;
  let alexaGateway: FakeAlexaGateway;

  beforeAll(async () => {
    db = createTestDatabase();
    ({ app, services, alexaGateway } = await createTestApp(db));
  });

  beforeEach(async () => {
    await resetDatabase(db);
  });

  afterAll(async () => {
    await app?.close();
    await db?.destroy();
  });

  async function call<T>(method: 'GET' | 'POST' | 'PATCH' | 'DELETE', url: string, payload?: object) {
    const response = await app.inject({ method, url: `/api/v1${url}`, payload });
    return { status: response.statusCode, body: (response.body ? response.json() : null) as T };
  }

  it('adds the product to the shopping list on checkout and emits an event', async () => {
    const container = (await call<Container>('POST', '/containers', { name: 'Glas M 1' })).body;
    await call('POST', '/products', { name: 'Gemüsebrühe', shoppingName: 'Brühe' });
    const entry = (
      await call<StockEntry>('POST', '/stock', {
        containerId: container.id,
        productName: 'Gemüsebrühe',
        quantity: 1,
        unit: 'l',
      })
    ).body;

    await call('POST', `/stock/${entry.id}/checkout`, { kind: 'consumed', addToShoppingList: true });

    const list = (await call<ShoppingItem[]>('GET', '/shopping')).body;
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ name: 'Brühe', source: 'checkout', sync: { status: 'pending' } });

    const events = await db
      .selectFrom('outbox')
      .select(['outb_topic'])
      .where('outb_topic', '=', 'shopping.item_added')
      .execute();
    expect(events).toHaveLength(1);
  });

  it('delivers a new item through the outbox to Alexa', async () => {
    await services.alexa.connect();
    const item = (await call<ShoppingItem>('POST', '/shopping', { name: 'Milch' })).body;

    // Due times come from the database clock, so the worker runs slightly ahead of it.
    const clock = fixedClock(new Date(Date.now() + 60_000));
    const outbox = new OutboxWorker(db, clock, silentLogger, 1000);
    outbox.on('shopping.item_added', (event) => services.alexa.handleItemAdded(event));
    await outbox.processBatch();

    expect(alexaGateway.items).toEqual(['Milch']);
    const synced = (await call<ShoppingItem[]>('GET', '/shopping')).body.find((i) => i.id === item.id);
    expect(synced?.sync?.status).toBe('synced');
    await services.alexa.disconnect();
  });

  it('does not duplicate open items with the same name', async () => {
    await call('POST', '/shopping', { name: 'Milch' });
    await call('POST', '/shopping', { name: 'milch' });
    expect((await call<ShoppingItem[]>('GET', '/shopping')).body).toHaveLength(1);
  });

  it('completes and deletes items', async () => {
    const item = (await call<ShoppingItem>('POST', '/shopping', { name: 'Reis' })).body;
    const done = await call<ShoppingItem>('PATCH', `/shopping/${item.id}`, { status: 'done' });
    expect(done.body.status).toBe('done');
    expect(done.body.doneAt).not.toBeNull();
    expect((await call('DELETE', `/shopping/${item.id}`)).status).toBe(204);
  });

  it('stores secret settings encrypted', async () => {
    await services.settings.set('test.secret', { token: 'abc' }, { secret: true });
    const raw = await sql<{ v: string }>`SELECT sett_value AS v FROM setting WHERE sett_key = 'test.secret'`.execute(db);
    expect(raw.rows[0]?.v).not.toContain('abc');
    expect(await services.settings.get('test.secret')).toEqual({ token: 'abc' });
  });
});

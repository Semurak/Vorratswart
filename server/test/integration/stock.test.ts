import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import type { Container, StockEntry } from '@vorratswart/shared/contracts';
import type { Db } from '../../src/core/db/database.js';
import { createTestApp, createTestDatabase, hasTestDatabase, resetDatabase } from '../helpers.js';

const ZWILLING = 'zwilling://zwillingapp/food-storage/in/?tc=12ML74&s=l&cc=1EC0';

describe.skipIf(!hasTestDatabase)('stock workflow (MariaDB)', () => {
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

  async function call<T>(method: 'GET' | 'POST' | 'PATCH' | 'DELETE', url: string, payload?: object) {
    const response = await app.inject({ method, url: `/api/v1${url}`, payload });
    return { status: response.statusCode, body: response.json() as T };
  }

  async function createZwillingContainer(): Promise<Container> {
    const { status, body } = await call<Container>('POST', '/containers', {
      name: 'Dose groß 3',
      size: 'l',
      codes: [{ type: 'zwilling', value: '1EC0', meta: { tc: '12ML74', s: 'l' } }],
    });
    expect(status).toBe(201);
    return body;
  }

  it('creates a container with an own code and resolves scans to it', async () => {
    const container = await createZwillingContainer();
    expect(container.codes.find((c) => c.type === 'zwilling')?.meta).toEqual({ tc: '12ML74', s: 'l' });
    expect(container.ownCode).toMatch(/^[A-Z0-9]{6}$/);
    expect(container.tagUrl).toBe(`https://vorratswart.test/c/${container.ownCode}`);

    const byZwilling = await call<{ status: string; container?: Container }>(
      'POST',
      '/containers/resolve',
      { text: ZWILLING },
    );
    expect(byZwilling.body).toMatchObject({ status: 'found', container: { id: container.id } });

    const byOwnUrl = await call<{ status: string }>('POST', '/containers/resolve', {
      text: container.tagUrl,
    });
    expect(byOwnUrl.body.status).toBe('found');

    const unknown = await call<{ status: string }>('POST', '/containers/resolve', {
      nfcSerial: '04:a2:3f:1b:22:6e:80',
    });
    expect(unknown.body).toEqual({
      status: 'unknown',
      codes: [{ type: 'nfc_uid', value: '04A23F1B226E80', meta: {} }],
    });
  });

  it('refuses a code that already belongs to another container', async () => {
    await createZwillingContainer();
    const { status, body } = await call<{ error: { code: string } }>('POST', '/containers', {
      name: 'Zweite Dose',
      codes: [{ type: 'zwilling', value: '1ec0' }],
    });
    expect(status).toBe(409);
    expect(body.error.code).toBe('CODE_TAKEN');
  });

  it('stores, checks out partially and fully, and undoes the last step', async () => {
    const container = await createZwillingContainer();
    await call('POST', '/products', { name: 'Bolognese', shelfLifeDays: 90, defaultUnit: 'portion' });

    const stored = await call<StockEntry>('POST', '/stock', {
      containerId: container.id,
      productName: 'bolognese',
      quantity: 3,
      unit: 'portion',
    });
    expect(stored.status).toBe(201);
    expect(stored.body).toMatchObject({
      product: { name: 'Bolognese' },
      quantity: 3,
      storedAt: '2026-12-20',
      bestBefore: '2027-03-20',
      status: 'active',
      expiry: { state: 'ok', daysLeft: 90 },
    });
    const entryId = stored.body.id;

    const occupied = await call<{ error: { code: string } }>('POST', '/stock', {
      containerId: container.id,
      productName: 'Chili',
      quantity: 1,
      unit: 'portion',
    });
    expect(occupied.body.error.code).toBe('CONTAINER_OCCUPIED');

    const partial = await call<StockEntry>('POST', `/stock/${entryId}/checkout`, {
      kind: 'consumed',
      quantity: 1,
    });
    expect(partial.body).toMatchObject({ quantity: 2, status: 'active' });

    const tooMuch = await call('POST', `/stock/${entryId}/checkout`, { kind: 'consumed', quantity: 5 });
    expect(tooMuch.status).toBe(400);

    const full = await call<StockEntry>('POST', `/stock/${entryId}/checkout`, { kind: 'discarded' });
    expect(full.body).toMatchObject({ quantity: 0, status: 'discarded' });

    const containerAfter = await call<Container>('GET', `/containers/${container.id}`);
    expect(containerAfter.body.activeEntry).toBeNull();

    const undone = await call<StockEntry>('POST', `/stock/${entryId}/undo`);
    expect(undone.body).toMatchObject({ quantity: 2, status: 'active', closedAt: null });

    const movements = await call<{ type: string; revertedAt: string | null }[]>(
      'GET',
      `/stock/${entryId}/movements`,
    );
    expect(movements.body.map((m) => [m.type, m.revertedAt !== null])).toEqual([
      ['discarded', true],
      ['consumed', false],
      ['stored', false],
    ]);
  });

  it('moves an entry and counts expiry states in the summary', async () => {
    const container = await createZwillingContainer();
    const other = (await call<Container>('POST', '/containers', { name: 'Glas M 1' })).body;
    const freezer = (await call<{ id: number; isFrozen: boolean }[]>('GET', '/locations')).body.find(
      (l) => l.isFrozen,
    )!;

    const soon = await call<StockEntry>('POST', '/stock', {
      containerId: container.id,
      productName: 'Gemüsebrühe',
      quantity: 1,
      unit: 'l',
      bestBefore: '2026-12-22',
    });
    await call('POST', '/stock', {
      containerId: other.id,
      productName: 'Pesto',
      quantity: 200,
      unit: 'g',
      bestBefore: '2026-12-18',
    });

    const moved = await call<StockEntry>('POST', `/stock/${soon.body.id}/move`, {
      locationId: freezer.id,
      bestBefore: '2027-06-20',
    });
    expect(moved.body).toMatchObject({ locationId: freezer.id, bestBefore: '2027-06-20' });

    const summary = await call('GET', '/stock/summary');
    expect(summary.body).toEqual({ active: 2, expired: 1, dueSoon: 0, dueSoonDays: 7 });

    const list = await call<StockEntry[]>('GET', '/stock');
    expect(list.body.map((e) => e.product.name)).toEqual(['Pesto', 'Gemüsebrühe']);
  });
});

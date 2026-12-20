import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { createDatabase, type Db } from '../src/core/db/database.js';
import { createTestApp } from './helpers.js';

/** HTTP behaviour that needs no database: validation, error format, health when the DB is down. */
describe('app without database', () => {
  let db: Db;
  let app: FastifyInstance;

  beforeAll(async () => {
    // Port 1 refuses connections immediately.
    db = createDatabase({
      host: '127.0.0.1',
      port: 1,
      database: 'none',
      user: 'none',
      password: '',
      poolSize: 1,
    });
    ({ app } = await createTestApp(db));
  });

  afterAll(async () => {
    await app.close();
    await db.destroy();
  });

  it('reports a degraded health when the database is unreachable', async () => {
    const response = await app.inject({ method: 'GET', url: '/api/health' });
    expect(response.statusCode).toBe(503);
    expect(response.json()).toMatchObject({ status: 'degraded', database: 'down' });
  });

  it('rejects invalid input with the uniform error body', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/api/v1/stock',
      payload: { containerId: 1, quantity: -1, unit: 'bucket' },
    });
    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({ error: { code: 'VALIDATION_FAILED' } });
  });

  it('returns 404 in the uniform format for unknown API routes', async () => {
    const response = await app.inject({ method: 'GET', url: '/api/v1/nope' });
    expect(response.statusCode).toBe(404);
    expect(response.json()).toMatchObject({ error: { code: 'NOT_FOUND' } });
  });

  it('serves the OpenAPI document', async () => {
    const response = await app.inject({ method: 'GET', url: '/api/docs/json' });
    expect(response.statusCode).toBe(200);
    expect(response.json().paths).toHaveProperty('/api/v1/stock/{id}/checkout');
  });
});

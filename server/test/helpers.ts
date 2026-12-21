import { sql } from 'kysely';
import { buildApp } from '../src/app.js';
import { fixedClock, type Clock } from '../src/core/clock.js';
import { createDatabase, type Db } from '../src/core/db/database.js';
import { migrateToLatest } from '../src/core/db/migrator.js';
import { createServices } from '../src/services.js';
import { FakeAlexaGateway } from './fake-alexa.js';
import { FakeTelegramGateway } from './fake-telegram.js';

export const TEST_NOW = new Date('2026-12-20T10:00:00Z');

/** Integration tests run only when a test database is configured (see README). */
export const hasTestDatabase = Boolean(process.env['TEST_DB_HOST']);

export function createTestDatabase(): Db {
  return createDatabase({
    host: process.env['TEST_DB_HOST'] ?? '127.0.0.1',
    port: Number(process.env['TEST_DB_PORT'] ?? 3306),
    database: process.env['TEST_DB_NAME'] ?? 'vorratswart_test',
    user: process.env['TEST_DB_USER'] ?? 'root',
    password: process.env['TEST_DB_PASSWORD'] ?? '',
    poolSize: 4,
  });
}

/** Drops all tables and migrates from scratch. */
export async function resetDatabase(db: Db): Promise<void> {
  const tables = await sql<{ name: string }>`
    SELECT table_name AS name FROM information_schema.tables WHERE table_schema = DATABASE()
  `.execute(db);
  await sql`SET FOREIGN_KEY_CHECKS = 0`.execute(db);
  for (const { name } of tables.rows) {
    await sql`DROP TABLE IF EXISTS ${sql.table(name)}`.execute(db);
  }
  await sql`SET FOREIGN_KEY_CHECKS = 1`.execute(db);
  await migrateToLatest(db);
}

export const TEST_APP_SECRET = 'test-secret-test-secret-test-secret-123';

export async function createTestApp(db: Db, clock: Clock = fixedClock(TEST_NOW)) {
  const alexaGateway = new FakeAlexaGateway();
  const telegramGateway = new FakeTelegramGateway();
  const services = createServices(
    db,
    clock,
    {
      dueSoonDays: 7,
      publicBaseUrl: 'https://vorratswart.test',
      appSecret: TEST_APP_SECRET,
      alexa: { proxyHost: '192.168.1.10', proxyPort: 3456, amazonPage: 'amazon.de' },
    },
    { alexaGateway, telegramGateway },
  );
  const app = await buildApp({ db, services, version: 'test' });
  return { app, services, alexaGateway, telegramGateway };
}

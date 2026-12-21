import { readFileSync } from 'node:fs';
import { pino } from 'pino';
import { buildApp } from './app.js';
import { systemClock } from './core/clock.js';
import { loadConfig } from './core/config.js';
import { createDatabase } from './core/db/database.js';
import { migrateToLatest } from './core/db/migrator.js';
import { OutboxWorker, pruneOutbox } from './core/outbox.js';
import { createServices } from './services.js';

const OUTBOX_RETENTION_DAYS = 30;

function readVersion(): string {
  try {
    const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as {
      version?: string;
    };
    return pkg.version ?? '0.0.0';
  } catch {
    return '0.0.0';
  }
}

async function main(): Promise<void> {
  const config = loadConfig();
  const logger = pino({
    level: config.logLevel,
    ...(config.env === 'development' ? { transport: { target: 'pino-pretty' } } : {}),
  });
  const clock = systemClock(config.timeZone);
  const db = createDatabase(config.db);

  if (config.migrateOnStart) {
    const applied = await migrateToLatest(db);
    if (applied.length > 0) logger.info({ migrations: applied }, 'Database migrated');
  }

  const services = createServices(db, clock, config, { logger });
  const app = await buildApp({
    db,
    services,
    version: readVersion(),
    webRoot: config.webRoot,
    logger,
  });

  // Integrations subscribe to domain events here.
  const outbox = new OutboxWorker(db, clock, logger, config.outboxPollMs);
  outbox.on('shopping.item_added', (event) => services.alexa.handleItemAdded(event));
  outbox.start();
  await pruneOutbox(db, OUTBOX_RETENTION_DAYS).catch((error: unknown) =>
    logger.warn({ err: error }, 'Outbox cleanup failed'),
  );
  await services.alexa.start();
  services.telegram.start();

  const shutdown = async (signal: string) => {
    logger.info({ signal }, 'Shutting down');
    services.alexa.stop();
    services.telegram.stop();
    await app.close();
    await outbox.stop();
    await db.destroy();
    process.exit(0);
  };
  process.once('SIGTERM', () => void shutdown('SIGTERM'));
  process.once('SIGINT', () => void shutdown('SIGINT'));

  await app.listen({ host: config.host, port: config.port });
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});

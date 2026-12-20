import { readFileSync } from 'node:fs';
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
  const clock = systemClock(config.timeZone);
  const db = createDatabase(config.db);
  const services = createServices(db, clock, config);

  const app = await buildApp({
    db,
    services,
    version: readVersion(),
    webRoot: config.webRoot,
    logger: {
      level: config.logLevel,
      ...(config.env === 'development' ? { transport: { target: 'pino-pretty' } } : {}),
    },
  });

  if (config.migrateOnStart) {
    const applied = await migrateToLatest(db);
    if (applied.length > 0) app.log.info({ migrations: applied }, 'Database migrated');
  }

  const outbox = new OutboxWorker(db, clock, app.log, config.outboxPollMs);
  // Integrations register their handlers here, e.g. outbox.on('stock.checked_out', …)
  outbox.start();
  await pruneOutbox(db, OUTBOX_RETENTION_DAYS).catch((error: unknown) =>
    app.log.warn({ err: error }, 'Outbox cleanup failed'),
  );

  const shutdown = async (signal: string) => {
    app.log.info({ signal }, 'Shutting down');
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

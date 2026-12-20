import { loadConfig } from '../core/config.js';
import { createDatabase } from '../core/db/database.js';
import { createMigrator, migrateToLatest } from '../core/db/migrator.js';

/** Usage: node dist/cli/migrate.js [latest|down] */
async function run(): Promise<void> {
  const command = process.argv[2] ?? 'latest';
  const db = createDatabase(loadConfig().db);
  try {
    if (command === 'latest') {
      const applied = await migrateToLatest(db);
      console.log(applied.length ? `Applied: ${applied.join(', ')}` : 'Already up to date');
    } else if (command === 'down') {
      const { error, results } = await createMigrator(db).migrateDown();
      if (error) throw error;
      console.log(`Reverted: ${results?.map((r) => r.migrationName).join(', ') || 'nothing'}`);
    } else {
      throw new Error(`Unknown command: ${command}`);
    }
  } finally {
    await db.destroy();
  }
}

run().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});

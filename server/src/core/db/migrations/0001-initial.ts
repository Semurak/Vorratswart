import { sql, type Kysely } from 'kysely';

const TABLE_OPTIONS = sql`ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`;
const NOW = sql`CURRENT_TIMESTAMP(3)`;

// Migrations receive Kysely<any> on purpose: they must not depend on the current schema types,
// which describe the latest state rather than the state at the time of this migration.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function up(db: Kysely<any>): Promise<void> {
  await db.schema
    .createTable('location')
    .addColumn('loca_id', 'integer', (c) => c.unsigned().autoIncrement().primaryKey())
    .addColumn('loca_name', 'varchar(120)', (c) => c.notNull().unique())
    .addColumn('loca_is_frozen', 'boolean', (c) => c.notNull().defaultTo(false))
    .addColumn('loca_sort_order', 'integer', (c) => c.notNull().defaultTo(100))
    .addColumn('loca_created_at', sql`datetime(3)`, (c) => c.notNull().defaultTo(NOW))
    .addColumn('loca_updated_at', sql`datetime(3)`, (c) =>
      c.notNull().defaultTo(NOW).modifyEnd(sql`ON UPDATE CURRENT_TIMESTAMP(3)`),
    )
    .modifyEnd(TABLE_OPTIONS)
    .execute();

  await db.schema
    .createTable('category')
    .addColumn('cate_id', 'integer', (c) => c.unsigned().autoIncrement().primaryKey())
    .addColumn('cate_name', 'varchar(120)', (c) => c.notNull().unique())
    .addColumn('cate_sort_order', 'integer', (c) => c.notNull().defaultTo(100))
    .addColumn('cate_created_at', sql`datetime(3)`, (c) => c.notNull().defaultTo(NOW))
    .modifyEnd(TABLE_OPTIONS)
    .execute();

  await db.schema
    .createTable('product')
    .addColumn('prod_id', 'integer', (c) => c.unsigned().autoIncrement().primaryKey())
    .addColumn('prod_name', 'varchar(120)', (c) => c.notNull().unique())
    .addColumn('prod_cate_id', 'integer', (c) =>
      c.unsigned().references('category.cate_id').onDelete('set null'),
    )
    .addColumn('prod_shelf_life_days', 'integer', (c) => c.unsigned())
    .addColumn('prod_default_unit', 'varchar(16)', (c) => c.notNull().defaultTo('portion'))
    .addColumn('prod_shopping_name', 'varchar(120)')
    .addColumn('prod_is_archived', 'boolean', (c) => c.notNull().defaultTo(false))
    .addColumn('prod_created_at', sql`datetime(3)`, (c) => c.notNull().defaultTo(NOW))
    .addColumn('prod_updated_at', sql`datetime(3)`, (c) =>
      c.notNull().defaultTo(NOW).modifyEnd(sql`ON UPDATE CURRENT_TIMESTAMP(3)`),
    )
    .modifyEnd(TABLE_OPTIONS)
    .execute();

  await db.schema
    .createTable('container')
    .addColumn('cont_id', 'integer', (c) => c.unsigned().autoIncrement().primaryKey())
    .addColumn('cont_name', 'varchar(120)', (c) => c.notNull())
    .addColumn('cont_size', 'varchar(32)')
    .addColumn('cont_default_loca_id', 'integer', (c) =>
      c.unsigned().references('location.loca_id').onDelete('set null'),
    )
    .addColumn('cont_note', 'text')
    .addColumn('cont_is_archived', 'boolean', (c) => c.notNull().defaultTo(false))
    .addColumn('cont_created_at', sql`datetime(3)`, (c) => c.notNull().defaultTo(NOW))
    .addColumn('cont_updated_at', sql`datetime(3)`, (c) =>
      c.notNull().defaultTo(NOW).modifyEnd(sql`ON UPDATE CURRENT_TIMESTAMP(3)`),
    )
    .modifyEnd(TABLE_OPTIONS)
    .execute();

  await db.schema
    .createTable('container_code')
    .addColumn('ccod_id', 'integer', (c) => c.unsigned().autoIncrement().primaryKey())
    .addColumn('ccod_cont_id', 'integer', (c) =>
      c.unsigned().notNull().references('container.cont_id').onDelete('cascade'),
    )
    .addColumn('ccod_type', 'varchar(16)', (c) => c.notNull())
    .addColumn('ccod_value', 'varchar(64)', (c) => c.notNull())
    .addColumn('ccod_meta', 'json', (c) => c.notNull().defaultTo(sql`('{}')`))
    .addColumn('ccod_own_cont_id', 'integer', (c) =>
      c.unsigned().generatedAlwaysAs(sql`IF(ccod_type = 'vorratswart', ccod_cont_id, NULL)`).stored(),
    )
    .addColumn('ccod_created_at', sql`datetime(3)`, (c) => c.notNull().defaultTo(NOW))
    .addUniqueConstraint('uq_ccod_type_value', ['ccod_type', 'ccod_value'])
    .addUniqueConstraint('uq_ccod_own_cont_id', ['ccod_own_cont_id'])
    .modifyEnd(TABLE_OPTIONS)
    .execute();

  await db.schema
    .createTable('stock_entry')
    .addColumn('stoc_id', 'integer', (c) => c.unsigned().autoIncrement().primaryKey())
    .addColumn('stoc_cont_id', 'integer', (c) =>
      c.unsigned().notNull().references('container.cont_id').onDelete('restrict'),
    )
    .addColumn('stoc_prod_id', 'integer', (c) =>
      c.unsigned().notNull().references('product.prod_id').onDelete('restrict'),
    )
    .addColumn('stoc_loca_id', 'integer', (c) =>
      c.unsigned().references('location.loca_id').onDelete('set null'),
    )
    .addColumn('stoc_quantity', 'decimal(12, 3)', (c) => c.notNull())
    .addColumn('stoc_initial_quantity', 'decimal(12, 3)', (c) => c.notNull())
    .addColumn('stoc_unit', 'varchar(16)', (c) => c.notNull())
    .addColumn('stoc_stored_at', 'date', (c) => c.notNull())
    .addColumn('stoc_best_before', 'date')
    .addColumn('stoc_status', 'varchar(16)', (c) => c.notNull().defaultTo('active'))
    .addColumn('stoc_closed_at', sql`datetime(3)`)
    .addColumn('stoc_note', 'text')
    .addColumn('stoc_active_cont_id', 'integer', (c) =>
      c.unsigned().generatedAlwaysAs(sql`IF(stoc_status = 'active', stoc_cont_id, NULL)`).stored(),
    )
    .addColumn('stoc_created_at', sql`datetime(3)`, (c) => c.notNull().defaultTo(NOW))
    .addColumn('stoc_updated_at', sql`datetime(3)`, (c) =>
      c.notNull().defaultTo(NOW).modifyEnd(sql`ON UPDATE CURRENT_TIMESTAMP(3)`),
    )
    .addUniqueConstraint('uq_stoc_active_cont_id', ['stoc_active_cont_id'])
    .modifyEnd(TABLE_OPTIONS)
    .execute();

  await db.schema
    .createIndex('ix_stoc_status_best_before')
    .on('stock_entry')
    .columns(['stoc_status', 'stoc_best_before'])
    .execute();

  await db.schema
    .createTable('stock_movement')
    .addColumn('stmv_id', 'integer', (c) => c.unsigned().autoIncrement().primaryKey())
    .addColumn('stmv_stoc_id', 'integer', (c) =>
      c.unsigned().notNull().references('stock_entry.stoc_id').onDelete('cascade'),
    )
    .addColumn('stmv_type', 'varchar(16)', (c) => c.notNull())
    .addColumn('stmv_quantity_delta', 'decimal(12, 3)', (c) => c.notNull())
    .addColumn('stmv_unit', 'varchar(16)', (c) => c.notNull())
    .addColumn('stmv_from_loca_id', 'integer', (c) =>
      c.unsigned().references('location.loca_id').onDelete('set null'),
    )
    .addColumn('stmv_to_loca_id', 'integer', (c) =>
      c.unsigned().references('location.loca_id').onDelete('set null'),
    )
    .addColumn('stmv_snapshot', 'json')
    .addColumn('stmv_note', 'text')
    .addColumn('stmv_reverted_at', sql`datetime(3)`)
    .addColumn('stmv_created_at', sql`datetime(3)`, (c) => c.notNull().defaultTo(NOW))
    .modifyEnd(TABLE_OPTIONS)
    .execute();

  await db.schema
    .createIndex('ix_stmv_type_created_at')
    .on('stock_movement')
    .columns(['stmv_type', 'stmv_created_at'])
    .execute();

  await db.schema
    .createTable('outbox')
    .addColumn('outb_id', 'bigint', (c) => c.unsigned().autoIncrement().primaryKey())
    .addColumn('outb_topic', 'varchar(64)', (c) => c.notNull())
    .addColumn('outb_payload', 'json', (c) => c.notNull())
    .addColumn('outb_status', 'varchar(16)', (c) => c.notNull().defaultTo('pending'))
    .addColumn('outb_attempts', 'integer', (c) => c.unsigned().notNull().defaultTo(0))
    .addColumn('outb_next_attempt_at', sql`datetime(3)`, (c) => c.notNull().defaultTo(NOW))
    .addColumn('outb_last_error', 'text')
    .addColumn('outb_processed_at', sql`datetime(3)`)
    .addColumn('outb_created_at', sql`datetime(3)`, (c) => c.notNull().defaultTo(NOW))
    .modifyEnd(TABLE_OPTIONS)
    .execute();

  await db.schema
    .createIndex('ix_outb_status_next_attempt_at')
    .on('outbox')
    .columns(['outb_status', 'outb_next_attempt_at'])
    .execute();

  // Default locations so the app is usable right away.
  await db
    .insertInto('location')
    .values([
      { loca_name: 'Kühlschrank', loca_is_frozen: false, loca_sort_order: 10 },
      { loca_name: 'Gefrierschrank', loca_is_frozen: true, loca_sort_order: 20 },
      { loca_name: 'Vorratsschrank', loca_is_frozen: false, loca_sort_order: 30 },
    ])
    .execute();
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function down(db: Kysely<any>): Promise<void> {
  for (const table of [
    'outbox',
    'stock_movement',
    'stock_entry',
    'container_code',
    'container',
    'product',
    'category',
    'location',
  ]) {
    await db.schema.dropTable(table).ifExists().execute();
  }
}

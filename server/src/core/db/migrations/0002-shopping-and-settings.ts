import { sql, type Kysely } from 'kysely';

const TABLE_OPTIONS = sql`ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`;
const NOW = sql`CURRENT_TIMESTAMP(3)`;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function up(db: Kysely<any>): Promise<void> {
  await db.schema
    .createTable('shopping_item')
    .addColumn('shop_id', 'integer', (c) => c.unsigned().autoIncrement().primaryKey())
    .addColumn('shop_name', 'varchar(120)', (c) => c.notNull())
    .addColumn('shop_quantity', 'decimal(12, 3)')
    .addColumn('shop_unit', 'varchar(16)')
    .addColumn('shop_prod_id', 'integer', (c) =>
      c.unsigned().references('product.prod_id').onDelete('set null'),
    )
    .addColumn('shop_stoc_id', 'integer', (c) =>
      c.unsigned().references('stock_entry.stoc_id').onDelete('set null'),
    )
    .addColumn('shop_status', 'varchar(16)', (c) => c.notNull().defaultTo('open'))
    .addColumn('shop_source', 'varchar(16)', (c) => c.notNull().defaultTo('manual'))
    .addColumn('shop_sync_status', 'varchar(16)')
    .addColumn('shop_sync_error', 'text')
    .addColumn('shop_synced_at', sql`datetime(3)`)
    .addColumn('shop_done_at', sql`datetime(3)`)
    .addColumn('shop_created_at', sql`datetime(3)`, (c) => c.notNull().defaultTo(NOW))
    .addColumn('shop_updated_at', sql`datetime(3)`, (c) =>
      c.notNull().defaultTo(NOW).modifyEnd(sql`ON UPDATE CURRENT_TIMESTAMP(3)`),
    )
    .modifyEnd(TABLE_OPTIONS)
    .execute();

  await db.schema
    .createIndex('ix_shop_status_name')
    .on('shopping_item')
    .columns(['shop_status', 'shop_name'])
    .execute();

  await db.schema
    .createTable('setting')
    .addColumn('sett_key', 'varchar(64)', (c) => c.primaryKey())
    .addColumn('sett_value', 'text', (c) => c.notNull())
    .addColumn('sett_is_secret', 'boolean', (c) => c.notNull().defaultTo(false))
    .addColumn('sett_updated_at', sql`datetime(3)`, (c) =>
      c.notNull().defaultTo(NOW).modifyEnd(sql`ON UPDATE CURRENT_TIMESTAMP(3)`),
    )
    .modifyEnd(TABLE_OPTIONS)
    .execute();
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function down(db: Kysely<any>): Promise<void> {
  await db.schema.dropTable('setting').ifExists().execute();
  await db.schema.dropTable('shopping_item').ifExists().execute();
}

import type { ColumnType, Generated, Insertable, Selectable, Updateable } from 'kysely';
import type { CodeType, MovementType, StockStatus, SyncStatus, Unit } from '@vorratswart/shared/contracts';

/**
 * Database schema.
 *
 * Naming convention: every table has a unique 4-character prefix and every column starts with it
 * (e.g. `cont_name`). Foreign keys use the own prefix followed by the referenced primary key
 * (e.g. `stoc_cont_id` -> `cont_id`). This keeps the origin of a column obvious, even in joins.
 *
 * | Table          | Prefix |
 * |----------------|--------|
 * | container      | cont_  |
 * | container_code | ccod_  |
 * | location       | loca_  |
 * | category       | cate_  |
 * | product        | prod_  |
 * | stock_entry    | stoc_  |
 * | stock_movement | stmv_  |
 * | outbox         | outb_  |
 * | shopping_item  | shop_  |
 * | setting        | sett_  |
 *
 * Prefixes must stay unique across the database; check this table before adding a new one.
 */

/** DATETIME(3) column filled by the database. Values are UTC. */
type CreatedAt = ColumnType<Date, never, never>;
type UpdatedAt = ColumnType<Date, never, never>;
/** DATE column, returned as YYYY-MM-DD string (see `dateStrings` in database.ts). */
type DateString = string;
/** Column computed by the database; never written by the application. */
type Computed<T> = ColumnType<T, never, never>;
/** JSON column. MariaDB stores JSON as LONGTEXT, so reads return the raw string. */
type Json = ColumnType<string, string, string>;

export interface ContainerTable {
  cont_id: Generated<number>;
  cont_name: string;
  cont_size: string | null;
  cont_default_loca_id: number | null;
  cont_note: string | null;
  cont_is_archived: ColumnType<boolean, boolean | undefined, boolean>;
  cont_created_at: CreatedAt;
  cont_updated_at: UpdatedAt;
}

export interface ContainerCodeTable {
  ccod_id: Generated<number>;
  ccod_cont_id: number;
  ccod_type: CodeType;
  ccod_value: string;
  ccod_meta: Json;
  /** Equals ccod_cont_id for 'vorratswart' codes, otherwise NULL. Unique: one own code per container. */
  ccod_own_cont_id: Computed<number | null>;
  ccod_created_at: CreatedAt;
}

export interface LocationTable {
  loca_id: Generated<number>;
  loca_name: string;
  loca_is_frozen: ColumnType<boolean, boolean | undefined, boolean>;
  loca_sort_order: ColumnType<number, number | undefined, number>;
  loca_created_at: CreatedAt;
  loca_updated_at: UpdatedAt;
}

export interface CategoryTable {
  cate_id: Generated<number>;
  cate_name: string;
  cate_sort_order: ColumnType<number, number | undefined, number>;
  cate_created_at: CreatedAt;
}

export interface ProductTable {
  prod_id: Generated<number>;
  prod_name: string;
  prod_cate_id: number | null;
  prod_shelf_life_days: number | null;
  prod_default_unit: Unit;
  prod_shopping_name: string | null;
  prod_is_archived: ColumnType<boolean, boolean | undefined, boolean>;
  prod_created_at: CreatedAt;
  prod_updated_at: UpdatedAt;
}

export interface StockEntryTable {
  stoc_id: Generated<number>;
  stoc_cont_id: number;
  stoc_prod_id: number;
  stoc_loca_id: number | null;
  stoc_quantity: number;
  stoc_initial_quantity: number;
  stoc_unit: Unit;
  stoc_stored_at: DateString;
  stoc_best_before: DateString | null;
  stoc_status: StockStatus;
  stoc_closed_at: Date | null;
  stoc_note: string | null;
  /** Equals stoc_cont_id while the entry is active, otherwise NULL. Unique: one active entry per container. */
  stoc_active_cont_id: Computed<number | null>;
  stoc_created_at: CreatedAt;
  stoc_updated_at: UpdatedAt;
}

export interface StockMovementTable {
  stmv_id: Generated<number>;
  stmv_stoc_id: number;
  stmv_type: MovementType;
  stmv_quantity_delta: number;
  stmv_unit: Unit;
  stmv_from_loca_id: number | null;
  stmv_to_loca_id: number | null;
  /** Entry state before this movement (JSON). Used to undo it. */
  stmv_snapshot: Json | null;
  stmv_note: string | null;
  stmv_reverted_at: Date | null;
  stmv_created_at: CreatedAt;
}

export const OUTBOX_STATUSES = ['pending', 'done', 'failed', 'skipped'] as const;
export type OutboxStatus = (typeof OUTBOX_STATUSES)[number];

export interface OutboxTable {
  outb_id: Generated<number>;
  outb_topic: string;
  outb_payload: Json;
  outb_status: ColumnType<OutboxStatus, OutboxStatus | undefined, OutboxStatus>;
  outb_attempts: ColumnType<number, number | undefined, number>;
  outb_next_attempt_at: ColumnType<Date, Date | undefined, Date>;
  outb_last_error: string | null;
  outb_processed_at: Date | null;
  outb_created_at: CreatedAt;
}

export interface ShoppingItemTable {
  shop_id: Generated<number>;
  shop_name: string;
  shop_quantity: number | null;
  shop_unit: Unit | null;
  shop_prod_id: number | null;
  shop_stoc_id: number | null;
  shop_status: ColumnType<'open' | 'done', 'open' | 'done' | undefined, 'open' | 'done'>;
  shop_source: ColumnType<'manual' | 'checkout', 'manual' | 'checkout' | undefined, 'manual' | 'checkout'>;
  shop_sync_status: SyncStatus | null;
  shop_sync_error: string | null;
  shop_synced_at: Date | null;
  shop_done_at: Date | null;
  shop_created_at: CreatedAt;
  shop_updated_at: UpdatedAt;
}

export interface SettingTable {
  sett_key: string;
  /** Plain JSON, or an encrypted envelope when sett_is_secret is true. */
  sett_value: string;
  sett_is_secret: ColumnType<boolean, boolean | undefined, boolean>;
  sett_updated_at: UpdatedAt;
}

export interface Database {
  container: ContainerTable;
  container_code: ContainerCodeTable;
  location: LocationTable;
  category: CategoryTable;
  product: ProductTable;
  stock_entry: StockEntryTable;
  stock_movement: StockMovementTable;
  outbox: OutboxTable;
  shopping_item: ShoppingItemTable;
  setting: SettingTable;
}

export type ContainerRow = Selectable<ContainerTable>;
export type ContainerCodeRow = Selectable<ContainerCodeTable>;
export type LocationRow = Selectable<LocationTable>;
export type ProductRow = Selectable<ProductTable>;
export type NewProductRow = Insertable<ProductTable>;
export type ProductUpdate = Updateable<ProductTable>;
export type StockEntryRow = Selectable<StockEntryTable>;
export type StockMovementRow = Selectable<StockMovementTable>;
export type OutboxRow = Selectable<OutboxTable>;
export type ShoppingItemRow = Selectable<ShoppingItemTable>;

import { getExpiry, type Movement, type StockEntry } from '@vorratswart/shared/contracts';
import type { StockEntryRow, StockMovementRow } from '../../core/db/schema.js';
import { toIsoString } from '../../core/json.js';
import type { EntrySnapshot, StockEntryView } from './stock.repository.js';

export function toStockEntry(row: StockEntryView, today: string, dueSoonDays: number): StockEntry {
  return {
    id: row.stoc_id,
    containerId: row.stoc_cont_id,
    containerName: row.cont_name,
    product: { id: row.stoc_prod_id, name: row.prod_name },
    quantity: row.stoc_quantity,
    initialQuantity: row.stoc_initial_quantity,
    unit: row.stoc_unit,
    locationId: row.stoc_loca_id,
    locationName: row.loca_name,
    storedAt: row.stoc_stored_at,
    bestBefore: row.stoc_best_before,
    status: row.stoc_status,
    closedAt: toIsoString(row.stoc_closed_at),
    note: row.stoc_note,
    expiry: getExpiry(row.stoc_best_before, today, dueSoonDays),
  };
}

export function toMovement(row: StockMovementRow): Movement {
  return {
    id: row.stmv_id,
    entryId: row.stmv_stoc_id,
    type: row.stmv_type,
    quantityDelta: row.stmv_quantity_delta,
    unit: row.stmv_unit,
    fromLocationId: row.stmv_from_loca_id,
    toLocationId: row.stmv_to_loca_id,
    createdAt: row.stmv_created_at.toISOString(),
    revertedAt: toIsoString(row.stmv_reverted_at),
    note: row.stmv_note,
  };
}

export function toSnapshot(row: StockEntryRow): EntrySnapshot {
  return {
    quantity: row.stoc_quantity,
    unit: row.stoc_unit,
    status: row.stoc_status,
    locationId: row.stoc_loca_id,
    storedAt: row.stoc_stored_at,
    bestBefore: row.stoc_best_before,
    note: row.stoc_note,
    closedAt: toIsoString(row.stoc_closed_at),
  };
}

/** Quantities are stored with 3 decimals; round to avoid floating point leftovers. */
export function roundQuantity(value: number): number {
  return Math.round(value * 1000) / 1000;
}

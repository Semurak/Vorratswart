/**
 * Quantity units. The key is persisted, the label is shown in the UI.
 * The database stores units as text, so adding a unit here needs no migration.
 */
export const UNITS = ['portion', 'g', 'kg', 'ml', 'l', 'pcs'] as const;
export type Unit = (typeof UNITS)[number];

/** UI labels (German). */
export const UNIT_LABELS: Readonly<Record<Unit, { singular: string; plural: string; short: string }>> = {
  portion: { singular: 'Portion', plural: 'Portionen', short: 'Port.' },
  g: { singular: 'Gramm', plural: 'Gramm', short: 'g' },
  kg: { singular: 'Kilogramm', plural: 'Kilogramm', short: 'kg' },
  ml: { singular: 'Milliliter', plural: 'Milliliter', short: 'ml' },
  l: { singular: 'Liter', plural: 'Liter', short: 'l' },
  pcs: { singular: 'Stück', plural: 'Stück', short: 'Stk.' },
};

export function isUnit(value: string): value is Unit {
  return (UNITS as readonly string[]).includes(value);
}

/** Formats a quantity for display, e.g. "3 Portionen" or "1,5 kg". */
export function formatQuantity(quantity: number, unit: Unit): string {
  const label = UNIT_LABELS[unit];
  const number = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 3 }).format(quantity);
  if (unit === 'portion') {
    return `${number} ${quantity === 1 ? label.singular : label.plural}`;
  }
  return `${number} ${label.short}`;
}

import {
  addDays,
  daysBetween,
  type IsoDate,
  type ProductReach,
  type ProductStats,
  type StatsWeek,
  type StockStats,
  type Unit,
} from '@vorratswart/shared/contracts';

/** Raw facts for a period; times are instants and get mapped to local dates here. */
export interface StatsInput {
  stored: { createdAt: Date }[];
  closed: {
    productId: number;
    name: string;
    status: 'consumed' | 'discarded';
    storedAt: IsoDate;
    closedAt: Date;
  }[];
  checkouts: {
    productId: number;
    name: string;
    type: 'consumed' | 'discarded';
    /** Negative: quantity taken out. */
    quantityDelta: number;
    unit: Unit;
    createdAt: Date;
  }[];
  stock: { productId: number; name: string; unit: Unit; quantity: number }[];
}

export interface StatsContext {
  today: IsoDate;
  days: number;
  /** Local calendar date of an instant. */
  dateOf(instant: Date): IsoDate;
}

const TOP_PRODUCTS = 10;

const round = (value: number, digits: number) => {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
};

const average = (values: number[]) =>
  values.length === 0 ? null : round(values.reduce((a, b) => a + b, 0) / values.length, 1);

/** Monday of the week containing `date`. */
export function weekStart(date: IsoDate): IsoDate {
  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
  return addDays(date, -((weekday + 6) % 7));
}

/**
 * Aggregates consumption statistics. Pure function: the repository delivers slightly more
 * rows than needed (UTC boundaries), and this function filters by local date.
 */
export function computeStockStats(input: StatsInput, context: StatsContext): StockStats {
  const { today, days } = context;
  const from = addDays(today, -(days - 1));
  const inPeriod = (instant: Date) => {
    const date = context.dateOf(instant);
    return date >= from && date <= today;
  };

  const stored = input.stored.filter((s) => inPeriod(s.createdAt));
  const closed = input.closed.filter((c) => inPeriod(c.closedAt));
  const checkouts = input.checkouts.filter((c) => inPeriod(c.createdAt));

  const storageDays = (c: StatsInput['closed'][number]) =>
    Math.max(0, daysBetween(c.storedAt, context.dateOf(c.closedAt)));

  // Totals
  const consumed = closed.filter((c) => c.status === 'consumed').length;
  const discarded = closed.length - consumed;
  const totals = {
    stored: stored.length,
    consumed,
    discarded,
    wasteRate: closed.length === 0 ? null : round(discarded / closed.length, 3),
    avgStorageDays: average(closed.map(storageDays)),
  };

  // Weeks
  const weeks = new Map<IsoDate, StatsWeek>();
  for (let week = weekStart(from); week <= today; week = addDays(week, 7)) {
    weeks.set(week, { weekStart: week, consumed: 0, discarded: 0 });
  }
  for (const c of closed) {
    const bucket = weeks.get(weekStart(context.dateOf(c.closedAt)));
    if (bucket) bucket[c.status]++;
  }

  // Products: quantities per product and unit, entry counts per product
  const products = new Map<string, ProductStats>();
  for (const c of checkouts) {
    const key = `${c.productId}:${c.unit}`;
    const row = products.get(key) ?? {
      productId: c.productId,
      name: c.name,
      unit: c.unit,
      consumedQuantity: 0,
      discardedQuantity: 0,
      closedEntries: 0,
      discardedEntries: 0,
      avgStorageDays: null,
    };
    const taken = -c.quantityDelta;
    if (c.type === 'consumed') row.consumedQuantity = round(row.consumedQuantity + taken, 3);
    else row.discardedQuantity = round(row.discardedQuantity + taken, 3);
    products.set(key, row);
  }
  const closedByProduct = Map.groupBy(closed, (c) => c.productId);
  for (const row of products.values()) {
    const entries = closedByProduct.get(row.productId) ?? [];
    row.closedEntries = entries.length;
    row.discardedEntries = entries.filter((e) => e.status === 'discarded').length;
    row.avgStorageDays = average(entries.map(storageDays));
  }
  const topProducts = [...products.values()]
    .sort(
      (a, b) =>
        b.closedEntries - a.closedEntries ||
        b.consumedQuantity + b.discardedQuantity - (a.consumedQuantity + a.discardedQuantity) ||
        a.name.localeCompare(b.name, 'de'),
    )
    .slice(0, TOP_PRODUCTS);

  // Reach: current stock divided by the average daily consumption in the period
  const reach: ProductReach[] = input.stock.map((s) => {
    const used = products.get(`${s.productId}:${s.unit}`)?.consumedQuantity ?? 0;
    const dailyUsage = round(used / days, 3);
    return {
      productId: s.productId,
      name: s.name,
      unit: s.unit,
      stockQuantity: round(s.quantity, 3),
      dailyUsage,
      daysLeft: used > 0 ? Math.floor((s.quantity * days) / used) : null,
    };
  });
  reach.sort(
    (a, b) =>
      (a.daysLeft ?? Number.POSITIVE_INFINITY) - (b.daysLeft ?? Number.POSITIVE_INFINITY) ||
      a.name.localeCompare(b.name, 'de'),
  );

  return { from, to: today, days, totals, weeks: [...weeks.values()], products: topProducts, reach };
}

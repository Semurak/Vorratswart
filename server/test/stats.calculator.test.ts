import { describe, expect, it } from 'vitest';
import { todayIn } from '@vorratswart/shared/contracts';
import { computeStockStats, weekStart, type StatsInput } from '../src/modules/stats/stats.calculator.js';

const context = {
  today: '2026-12-21',
  days: 30,
  dateOf: (instant: Date) => todayIn('Europe/Berlin', instant),
};

const at = (iso: string) => new Date(iso);

const empty: StatsInput = { stored: [], closed: [], checkouts: [], stock: [] };

describe('weekStart', () => {
  it('returns the Monday of the week', () => {
    expect(weekStart('2026-12-21')).toBe('2026-12-21'); // Monday
    expect(weekStart('2026-12-27')).toBe('2026-12-21'); // Sunday
    expect(weekStart('2026-12-20')).toBe('2026-12-14');
  });
});

describe('computeStockStats', () => {
  it('returns empty totals and one bucket per week for an empty period', () => {
    const stats = computeStockStats(empty, context);
    expect(stats.from).toBe('2026-11-22');
    expect(stats.totals).toEqual({
      stored: 0,
      consumed: 0,
      discarded: 0,
      wasteRate: null,
      avgStorageDays: null,
    });
    expect(stats.weeks[0]?.weekStart).toBe('2026-11-16');
    expect(stats.weeks.at(-1)?.weekStart).toBe('2026-12-21');
    expect(stats.weeks).toHaveLength(6);
  });

  it('counts closed entries, waste rate and storage days within the local period', () => {
    const stats = computeStockStats(
      {
        ...empty,
        stored: [{ createdAt: at('2026-12-01T10:00:00Z') }, { createdAt: at('2026-10-01T10:00:00Z') }],
        closed: [
          { productId: 1, name: 'Gulasch', status: 'consumed', storedAt: '2026-12-01', closedAt: at('2026-12-11T18:00:00Z') },
          { productId: 1, name: 'Gulasch', status: 'consumed', storedAt: '2026-12-10', closedAt: at('2026-12-14T18:00:00Z') },
          { productId: 2, name: 'Milch', status: 'discarded', storedAt: '2026-12-02', closedAt: at('2026-12-20T09:00:00Z') },
          // 23:30 UTC on 21 Nov is already 22 Nov in Berlin: inside the period
          { productId: 2, name: 'Milch', status: 'consumed', storedAt: '2026-11-20', closedAt: at('2026-11-21T23:30:00Z') },
          // Outside the period
          { productId: 2, name: 'Milch', status: 'consumed', storedAt: '2026-11-01', closedAt: at('2026-11-21T12:00:00Z') },
        ],
      },
      context,
    );
    expect(stats.totals).toEqual({
      stored: 1,
      consumed: 3,
      discarded: 1,
      wasteRate: 0.25,
      avgStorageDays: 8.5, // (10 + 4 + 18 + 2) / 4
    });
    const week = (start: string) => stats.weeks.find((w) => w.weekStart === start);
    expect(week('2026-11-16')).toEqual({ weekStart: '2026-11-16', consumed: 1, discarded: 0 });
    expect(week('2026-12-07')).toEqual({ weekStart: '2026-12-07', consumed: 1, discarded: 0 });
    expect(week('2026-12-14')).toEqual({ weekStart: '2026-12-14', consumed: 1, discarded: 1 });
  });

  it('sums quantities per product and unit and estimates the reach of the current stock', () => {
    const checkout = (productId: number, name: string, type: 'consumed' | 'discarded', delta: number, unit: 'portion' | 'l') => ({
      productId,
      name,
      type,
      quantityDelta: delta,
      unit,
      createdAt: at('2026-12-15T12:00:00Z'),
    });
    const stats = computeStockStats(
      {
        ...empty,
        closed: [
          { productId: 1, name: 'Gulasch', status: 'consumed', storedAt: '2026-12-01', closedAt: at('2026-12-15T12:00:00Z') },
        ],
        checkouts: [
          checkout(1, 'Gulasch', 'consumed', -2, 'portion'),
          checkout(1, 'Gulasch', 'consumed', -4, 'portion'),
          checkout(2, 'Milch', 'discarded', -0.5, 'l'),
        ],
        stock: [
          { productId: 1, name: 'Gulasch', unit: 'portion', quantity: 3 },
          { productId: 2, name: 'Milch', unit: 'l', quantity: 1 },
        ],
      },
      context,
    );

    expect(stats.products).toEqual([
      {
        productId: 1,
        name: 'Gulasch',
        unit: 'portion',
        consumedQuantity: 6,
        discardedQuantity: 0,
        closedEntries: 1,
        discardedEntries: 0,
        avgStorageDays: 14,
      },
      {
        productId: 2,
        name: 'Milch',
        unit: 'l',
        consumedQuantity: 0,
        discardedQuantity: 0.5,
        closedEntries: 0,
        discardedEntries: 0,
        avgStorageDays: null,
      },
    ]);
    // 6 portions in 30 days = 0.2 per day; 3 portions last 15 days. Milk was never eaten.
    expect(stats.reach).toEqual([
      { productId: 1, name: 'Gulasch', unit: 'portion', stockQuantity: 3, dailyUsage: 0.2, daysLeft: 15 },
      { productId: 2, name: 'Milch', unit: 'l', stockQuantity: 1, dailyUsage: 0, daysLeft: null },
    ]);
  });
});

import { describe, expect, it } from 'vitest';
import { addDays, daysBetween, getExpiry, isIsoDate, todayIn } from './dates.js';

describe('dates', () => {
  it('detects valid calendar dates', () => {
    expect(isIsoDate('2026-12-20')).toBe(true);
    expect(isIsoDate('2026-02-30')).toBe(false);
    expect(isIsoDate('20.12.2026')).toBe(false);
  });

  it('handles daylight saving changes without offset', () => {
    expect(addDays('2026-03-28', 2)).toBe('2026-03-30');
    expect(daysBetween('2026-10-24', '2026-10-26')).toBe(2);
  });

  it('computes the expiry state', () => {
    expect(getExpiry(null, '2026-12-20', 7)).toEqual({ state: 'none', daysLeft: null });
    expect(getExpiry('2026-12-19', '2026-12-20', 7)).toEqual({ state: 'expired', daysLeft: -1 });
    expect(getExpiry('2026-12-20', '2026-12-20', 7)).toEqual({ state: 'due_soon', daysLeft: 0 });
    expect(getExpiry('2026-12-27', '2026-12-20', 7)).toEqual({ state: 'due_soon', daysLeft: 7 });
    expect(getExpiry('2026-12-28', '2026-12-20', 7)).toEqual({ state: 'ok', daysLeft: 8 });
  });

  it('returns today in the given time zone', () => {
    // 23:30 UTC is already the next day in Berlin (winter time)
    expect(todayIn('Europe/Berlin', new Date('2026-12-20T23:30:00Z'))).toBe('2026-12-21');
  });
});

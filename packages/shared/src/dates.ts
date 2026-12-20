/**
 * Helpers for plain calendar dates in YYYY-MM-DD format.
 * Best-before and storage dates have no time of day, so all arithmetic runs in UTC
 * to keep daylight saving changes from shifting days.
 */
export type IsoDate = string;

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const DAY_MS = 86_400_000;

export function isIsoDate(value: string): boolean {
  const match = ISO_DATE.exec(value);
  if (!match) return false;
  const [, y, m, d] = match.map(Number) as [number, number, number, number];
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

function toUtcMs(date: IsoDate): number {
  if (!isIsoDate(date)) throw new RangeError(`Invalid date: ${date}`);
  return Date.parse(`${date}T00:00:00Z`);
}

export function addDays(date: IsoDate, days: number): IsoDate {
  return new Date(toUtcMs(date) + days * DAY_MS).toISOString().slice(0, 10);
}

/** Days from `from` to `to`; negative if `to` is before `from`. */
export function daysBetween(from: IsoDate, to: IsoDate): number {
  return Math.round((toUtcMs(to) - toUtcMs(from)) / DAY_MS);
}

/** Today's date in the given time zone. */
export function todayIn(timeZone: string, now: Date = new Date()): IsoDate {
  // en-CA formats as YYYY-MM-DD
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

export const EXPIRY_STATES = ['expired', 'due_soon', 'ok', 'none'] as const;
export type ExpiryState = (typeof EXPIRY_STATES)[number];

export interface ExpiryInfo {
  state: ExpiryState;
  /** Days until best-before; negative when expired; null without a best-before date. */
  daysLeft: number | null;
}

export function getExpiry(bestBefore: IsoDate | null, today: IsoDate, dueSoonDays: number): ExpiryInfo {
  if (!bestBefore) return { state: 'none', daysLeft: null };
  const daysLeft = daysBetween(today, bestBefore);
  if (daysLeft < 0) return { state: 'expired', daysLeft };
  if (daysLeft <= dueSoonDays) return { state: 'due_soon', daysLeft };
  return { state: 'ok', daysLeft };
}

import { todayIn, type IsoDate } from '@vorratswart/shared/contracts';

/** Time source. Tests can replace it with a fixed time. */
export interface Clock {
  now(): Date;
  /** Today's date in the household time zone. */
  today(): IsoDate;
  /** Calendar date of an instant in the household time zone. */
  dateOf(instant: Date): IsoDate;
  /** Current hour (0–23) in the household time zone. */
  hour(): number;
}

function hourIn(timeZone: string, now: Date): number {
  const hour = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', hourCycle: 'h23' }).format(
    now,
  );
  return Number(hour);
}

export function systemClock(timeZone: string): Clock {
  return {
    now: () => new Date(),
    today: () => todayIn(timeZone),
    dateOf: (instant) => todayIn(timeZone, instant),
    hour: () => hourIn(timeZone, new Date()),
  };
}

export function fixedClock(now: Date, timeZone = 'Europe/Berlin'): Clock {
  return {
    now: () => new Date(now),
    today: () => todayIn(timeZone, now),
    dateOf: (instant) => todayIn(timeZone, instant),
    hour: () => hourIn(timeZone, now),
  };
}

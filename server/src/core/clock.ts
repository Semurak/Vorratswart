import { todayIn, type IsoDate } from '@vorratswart/shared/contracts';

/** Time source. Tests can replace it with a fixed time. */
export interface Clock {
  now(): Date;
  /** Today's date in the household time zone. */
  today(): IsoDate;
}

export function systemClock(timeZone: string): Clock {
  return {
    now: () => new Date(),
    today: () => todayIn(timeZone),
  };
}

export function fixedClock(now: Date, timeZone = 'Europe/Berlin'): Clock {
  return {
    now: () => new Date(now),
    today: () => todayIn(timeZone, now),
  };
}

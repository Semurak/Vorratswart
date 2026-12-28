/**
 * Parses a JSON column, delivered as text (see `jsonStrings` in database.ts).
 * Only an empty column yields `fallback`; anything unreadable throws, so it cannot go unnoticed.
 */
export function parseJson<T>(value: string | null | undefined, fallback: T): T {
  if (value === null || value === undefined || value === '') return fallback;
  return JSON.parse(value) as T;
}

export function toIsoString(value: Date | null): string | null {
  return value ? value.toISOString() : null;
}

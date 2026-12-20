/** Parses a JSON column. MariaDB returns JSON as text; a broken value falls back to `fallback`. */
export function parseJson<T>(value: string | null | undefined, fallback: T): T {
  if (value === null || value === undefined || value === '') return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

export function toIsoString(value: Date | null): string | null {
  return value ? value.toISOString() : null;
}

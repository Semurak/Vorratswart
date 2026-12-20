/** Removes keys whose value is `undefined`, so partial updates only touch provided fields. */
export function stripUndefined<T extends object>(values: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(values).filter(([, value]) => value !== undefined),
  ) as Partial<T>;
}

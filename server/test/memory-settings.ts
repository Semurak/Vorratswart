/** In-memory stand-in for SettingsService; records whether a value was stored as secret. */
export class MemorySettings {
  readonly values = new Map<string, { value: unknown; secret: boolean }>();

  async get<T>(key: string) {
    return structuredClone(this.values.get(key)?.value) as T | undefined;
  }

  async set(key: string, value: unknown, options: { secret?: boolean } = {}) {
    this.values.set(key, { value: structuredClone(value), secret: options.secret ?? false });
  }

  async delete(key: string) {
    this.values.delete(key);
  }
}

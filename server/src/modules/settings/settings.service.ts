import type { Db } from '../../core/db/database.js';
import type { SecretBox } from '../../core/secret-box.js';

/**
 * Key/value settings stored as JSON. Secrets are encrypted with the SecretBox.
 * Keys are namespaced by module, e.g. "alexa.registration".
 */
export class SettingsService {
  constructor(
    private readonly db: Db,
    private readonly secrets: SecretBox,
  ) {}

  async get<T>(key: string): Promise<T | undefined> {
    const row = await this.db
      .selectFrom('setting')
      .select(['sett_value', 'sett_is_secret'])
      .where('sett_key', '=', key)
      .executeTakeFirst();
    if (!row) return undefined;
    const json = row.sett_is_secret ? this.secrets.decrypt(row.sett_value) : row.sett_value;
    return JSON.parse(json) as T;
  }

  async set(key: string, value: unknown, options: { secret?: boolean } = {}): Promise<void> {
    const json = JSON.stringify(value);
    const stored = options.secret ? this.secrets.encrypt(json) : json;
    const isSecret = options.secret ?? false;
    await this.db
      .insertInto('setting')
      .values({ sett_key: key, sett_value: stored, sett_is_secret: isSecret })
      .onDuplicateKeyUpdate({ sett_value: stored, sett_is_secret: isSecret })
      .execute();
  }

  async delete(key: string): Promise<void> {
    await this.db.deleteFrom('setting').where('sett_key', '=', key).execute();
  }
}

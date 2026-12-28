import { Kysely, MysqlDialect, type Transaction } from 'kysely';
import { createPool, type FieldPacket } from 'mysql2';
import type { AppConfig } from '../config.js';
import type { Database } from './schema.js';

export type Db = Kysely<Database>;
/** Anything that can run queries: the root instance or an open transaction. */
export type Executor = Kysely<Database> | Transaction<Database>;

interface TypeCastField {
  type: FieldPacket['type'] | string;
  length: number;
  string(): string | null;
}

export function createDatabase(config: AppConfig['db']): Db {
  const pool = createPool({
    host: config.host,
    port: config.port,
    database: config.database,
    user: config.user,
    password: config.password,
    connectionLimit: config.poolSize,
    charset: 'utf8mb4',
    // All DATETIME values are UTC. DATE values stay plain strings (YYYY-MM-DD).
    timezone: 'Z',
    dateStrings: ['DATE'],
    decimalNumbers: true,
    // mysql2 would parse MariaDB JSON columns itself; the schema and parseJson() expect text.
    jsonStrings: true,
    // TINYINT(1) is the boolean type in MariaDB.
    typeCast(field: TypeCastField, next: () => unknown) {
      if (field.type === 'TINY' && field.length === 1) {
        const value = field.string();
        return value === null ? null : value === '1';
      }
      return next();
    },
  });
  // Every connection works in UTC so CURRENT_TIMESTAMP matches the stored values.
  pool.on('connection', (connection) => {
    connection.query("SET time_zone = '+00:00'");
  });

  return new Kysely<Database>({ dialect: new MysqlDialect({ pool }) });
}

import { z } from 'zod';

const BooleanFromEnv = z
  .enum(['true', 'false', '1', '0'])
  .transform((v) => v === 'true' || v === '1');

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  HOST: z.string().default('0.0.0.0'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),

  DB_HOST: z.string().default('localhost'),
  DB_PORT: z.coerce.number().int().default(3306),
  DB_NAME: z.string().default('vorratswart'),
  DB_USER: z.string().default('vorratswart'),
  DB_PASSWORD: z.string().default(''),
  DB_POOL_SIZE: z.coerce.number().int().min(1).max(50).default(10),

  PUBLIC_BASE_URL: z.url().default('http://localhost:3000'),
  APP_SECRET: z.string().min(32, 'APP_SECRET must be at least 32 characters long'),
  TIME_ZONE: z.string().default('Europe/Berlin'),
  DUE_SOON_DAYS: z.coerce.number().int().min(0).max(365).default(7),

  MIGRATE_ON_START: BooleanFromEnv.default(true),
  OUTBOX_POLL_MS: z.coerce.number().int().min(250).default(5000),
  /** Directory of the built Angular frontend. Empty = serve the API only. */
  WEB_ROOT: z.string().optional(),

  /** Host or LAN IP of the Docker host, as typed in the browser to open the Amazon login proxy. */
  ALEXA_PROXY_HOST: z.string().optional(),
  ALEXA_PROXY_PORT: z.coerce.number().int().min(1).max(65535).default(3456),
  AMAZON_PAGE: z.string().default('amazon.de'),
});

export interface AppConfig {
  env: 'development' | 'production' | 'test';
  host: string;
  port: number;
  logLevel: string;
  db: {
    host: string;
    port: number;
    database: string;
    user: string;
    password: string;
    poolSize: number;
  };
  publicBaseUrl: string;
  appSecret: string;
  timeZone: string;
  dueSoonDays: number;
  migrateOnStart: boolean;
  outboxPollMs: number;
  webRoot: string | undefined;
  alexa: {
    proxyHost: string | undefined;
    proxyPort: number;
    amazonPage: string;
  };
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const result = EnvSchema.safeParse(env);
  if (!result.success) {
    const issues = result.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`).join('\n');
    throw new Error(`Invalid configuration:\n${issues}`);
  }
  const e = result.data;
  return {
    env: e.NODE_ENV,
    host: e.HOST,
    port: e.PORT,
    logLevel: e.LOG_LEVEL,
    db: {
      host: e.DB_HOST,
      port: e.DB_PORT,
      database: e.DB_NAME,
      user: e.DB_USER,
      password: e.DB_PASSWORD,
      poolSize: e.DB_POOL_SIZE,
    },
    publicBaseUrl: e.PUBLIC_BASE_URL.replace(/\/+$/, ''),
    appSecret: e.APP_SECRET,
    timeZone: e.TIME_ZONE,
    dueSoonDays: e.DUE_SOON_DAYS,
    migrateOnStart: e.MIGRATE_ON_START,
    outboxPollMs: e.OUTBOX_POLL_MS,
    webRoot: e.WEB_ROOT || undefined,
    alexa: {
      proxyHost: e.ALEXA_PROXY_HOST || undefined,
      proxyPort: e.ALEXA_PROXY_PORT,
      amazonPage: e.AMAZON_PAGE,
    },
  };
}

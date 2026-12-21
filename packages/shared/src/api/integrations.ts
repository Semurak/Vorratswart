import { z } from 'zod';

export const ALEXA_STATES = [
  /** No login stored. */
  'disconnected',
  /** Login proxy is running and waits for the user to sign in to Amazon. */
  'awaiting_login',
  /** Login stored, initialising the connection. */
  'connecting',
  'connected',
  /** Login stored but the connection failed (e.g. Amazon rejected the session). */
  'error',
  /** The login proxy is not configured on the server (ALEXA_PROXY_HOST missing). */
  'unavailable',
] as const;
export const AlexaStateSchema = z.enum(ALEXA_STATES);
export type AlexaState = z.infer<typeof AlexaStateSchema>;

export const AlexaStatusSchema = z.object({
  state: AlexaStateSchema,
  /** URL of the Amazon login proxy while state is awaiting_login. */
  loginUrl: z.string().nullable(),
  /** Last error, if any. */
  error: z.string().nullable(),
  /** Amazon page used for the login, e.g. amazon.de */
  amazonPage: z.string(),
  connectedAt: z.string().nullable(),
});
export type AlexaStatus = z.infer<typeof AlexaStatusSchema>;

export const AlexaTestSchema = z.object({
  text: z.string().trim().min(1).max(120).default('Vorratswart Test'),
});
export type AlexaTestInput = z.input<typeof AlexaTestSchema>;

export const TELEGRAM_STATES = [
  /** No bot token stored. */
  'disconnected',
  /** Bot token stored; waiting for the user to send /start to the bot. */
  'awaiting_chat',
  'connected',
] as const;
export const TelegramStateSchema = z.enum(TELEGRAM_STATES);
export type TelegramState = z.infer<typeof TelegramStateSchema>;

export const TelegramPreferencesSchema = z.object({
  /** Daily message with expired and soon due entries. */
  digestEnabled: z.boolean(),
  /** Hour of the day (household time zone) for the daily message. */
  digestHour: z.number().int().min(0).max(23),
  /** Message when an integration such as Alexa loses its connection. */
  alertsEnabled: z.boolean(),
});
export type TelegramPreferences = z.infer<typeof TelegramPreferencesSchema>;

export const TelegramStatusSchema = z.object({
  state: TelegramStateSchema,
  /** Bot username without @. */
  botName: z.string().nullable(),
  /** Deep link that opens a private chat with the bot and sends the link code (while awaiting_chat). */
  linkUrl: z.string().nullable(),
  /** Deep link that lets the user pick a group, adds the bot and sends the link code there. */
  groupLinkUrl: z.string().nullable(),
  /** Code the user can send manually: `/start <code>`. */
  linkCode: z.string().nullable(),
  /** Name of the linked chat. */
  chatName: z.string().nullable(),
  /** True when messages go to a group instead of a private chat. */
  chatIsGroup: z.boolean(),
  preferences: TelegramPreferencesSchema,
  /** Date of the last daily message (YYYY-MM-DD). */
  lastDigestDate: z.string().nullable(),
  error: z.string().nullable(),
});
export type TelegramStatus = z.infer<typeof TelegramStatusSchema>;

export const TelegramConnectSchema = z.object({
  /** Token from @BotFather, e.g. 123456789:AA… */
  token: z
    .string()
    .trim()
    .regex(/^\d{5,}:[A-Za-z0-9_-]{30,}$/, 'Expected a bot token like 123456789:AA…'),
});
export type TelegramConnectInput = z.input<typeof TelegramConnectSchema>;

export const TelegramPreferencesUpdateSchema = TelegramPreferencesSchema.partial();
export type TelegramPreferencesUpdate = z.input<typeof TelegramPreferencesUpdateSchema>;

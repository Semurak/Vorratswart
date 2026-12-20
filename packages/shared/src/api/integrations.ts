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

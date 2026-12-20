/**
 * Boundary to Amazon. The service talks to this interface only, so it can be tested
 * with a fake and the unofficial library can be swapped if Amazon breaks it.
 */

/** Opaque Amazon session (cookie and device registration). Stored encrypted. */
export type AlexaSession = Record<string, unknown>;

export interface AlexaConnection {
  addToShoppingList(text: string): Promise<void>;
  stop(): void;
}

export interface AlexaConnectOptions {
  /** Stored session; null starts a fresh login through the proxy. */
  session: AlexaSession | null;
  /** Called when the user has to sign in at this URL. */
  onLoginRequired(url: string): void;
  /** Called whenever Amazon issued new session data (login and periodic refresh). */
  onSessionChanged(session: AlexaSession): void;
  /** Called for errors after the connection was established (e.g. a failed refresh). */
  onBackgroundError(error: Error): void;
}

export interface AlexaGateway {
  /** Resolves once connected. With a login, this waits until the user has signed in. */
  connect(options: AlexaConnectOptions): Promise<AlexaConnection>;
}

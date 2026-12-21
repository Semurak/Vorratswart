/**
 * Port for push notifications about the system itself (not about stock).
 * Integrations report problems here without knowing which messenger delivers them.
 */
export interface IntegrationAlert {
  source: 'alexa';
  /** Technical reason, e.g. the error message. */
  reason: string;
}

export interface Notifier {
  /** Must never throw; delivery problems are logged by the implementation. */
  alert(alert: IntegrationAlert): Promise<void>;
}

export const noopNotifier: Notifier = { alert: async () => undefined };

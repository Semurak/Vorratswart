import type { AlexaState, AlexaStatus } from '@vorratswart/shared/contracts';
import type { Clock } from '../../core/clock.js';
import type { DomainEvents } from '../../core/events.js';
import { ValidationError } from '../../core/errors.js';
import type { Logger } from '../../core/logger.js';
import { noopNotifier, type Notifier } from '../../core/notifier.js';
import type { SettingsService } from '../../modules/settings/settings.service.js';
import type { ShoppingService } from '../../modules/shopping/shopping.service.js';
import type { AlexaConnection, AlexaGateway, AlexaSession } from './alexa.gateway.js';

const SESSION_KEY = 'alexa.session';
const CONNECTED_AT_KEY = 'alexa.connectedAt';

export interface AlexaServiceOptions {
  /** False when ALEXA_PROXY_HOST is missing: a new login is impossible. */
  loginAvailable: boolean;
  amazonPage: string;
}

/**
 * Connection to the Alexa shopping list.
 * Keeps one connection per process, stores the Amazon session encrypted and syncs
 * new shopping items that arrive through the outbox (`shopping.item_added`).
 */
export class AlexaService {
  private state: AlexaState = 'disconnected';
  private loginUrl: string | null = null;
  private lastError: string | null = null;
  private connectedAt: string | null = null;
  private connection: AlexaConnection | null = null;
  /** Increases with every connect/disconnect, so late callbacks of old attempts are ignored. */
  private generation = 0;

  constructor(
    private readonly gateway: AlexaGateway,
    private readonly settings: SettingsService,
    private readonly shopping: ShoppingService,
    private readonly clock: Clock,
    private readonly logger: Logger,
    private readonly options: AlexaServiceOptions,
    /** Told when an established connection breaks, e.g. Amazon ended the session. */
    private readonly notifier: Notifier = noopNotifier,
  ) {
    if (!options.loginAvailable) this.state = 'unavailable';
  }

  status(): AlexaStatus {
    return {
      state: this.state,
      loginUrl: this.state === 'awaiting_login' ? this.loginUrl : null,
      error: this.lastError,
      amazonPage: this.options.amazonPage,
      connectedAt: this.connectedAt,
    };
  }

  /** Reconnects with the stored session after a restart. Never throws. */
  async start(): Promise<void> {
    try {
      const session = await this.settings.get<AlexaSession>(SESSION_KEY);
      if (!session) return;
      this.connectedAt = (await this.settings.get<string>(CONNECTED_AT_KEY)) ?? null;
      void this.open(session);
    } catch (error) {
      this.fail(this.generation, error);
    }
  }

  /** Starts a fresh Amazon login through the login proxy. */
  async connect(): Promise<AlexaStatus> {
    if (!this.options.loginAvailable) {
      throw new ValidationError('Set ALEXA_PROXY_HOST to enable the Amazon login');
    }
    this.close();
    await this.settings.delete(SESSION_KEY);
    void this.open(null);
    // Give the library a moment to start the proxy, so the status already contains the URL.
    await new Promise((resolve) => setTimeout(resolve, 1500));
    return this.status();
  }

  async disconnect(): Promise<AlexaStatus> {
    this.close();
    await this.settings.delete(SESSION_KEY);
    await this.settings.delete(CONNECTED_AT_KEY);
    this.connectedAt = null;
    this.lastError = null;
    this.state = this.options.loginAvailable ? 'disconnected' : 'unavailable';
    return this.status();
  }

  /** Adds a test item directly to the Alexa shopping list. */
  async test(text: string): Promise<void> {
    if (!this.connection) throw new ValidationError('Alexa is not connected');
    await this.connection.addToShoppingList(text);
  }

  /** Outbox handler for `shopping.item_added`. Throwing makes the outbox retry later. */
  async handleItemAdded(event: DomainEvents['shopping.item_added']): Promise<void> {
    if (!this.connection || this.state !== 'connected') {
      await this.shopping.markSync(event.itemId, 'skipped', 'Alexa not connected');
      return;
    }
    try {
      await this.connection.addToShoppingList(event.name);
      await this.shopping.markSync(event.itemId, 'synced');
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await this.shopping.markSync(event.itemId, 'failed', message);
      throw error;
    }
  }

  stop(): void {
    this.close();
  }

  private async open(session: AlexaSession | null): Promise<void> {
    const generation = ++this.generation;
    const current = () => generation === this.generation;
    this.state = session ? 'connecting' : 'awaiting_login';
    this.lastError = null;

    try {
      const connection = await this.gateway.connect({
        session,
        onLoginRequired: (url) => {
          if (!current()) return;
          this.loginUrl = url;
          this.state = 'awaiting_login';
        },
        onSessionChanged: (next) => {
          if (!current()) return;
          this.settings
            .set(SESSION_KEY, next, { secret: true })
            .catch((error: unknown) => this.logger.error({ err: error }, 'Saving Alexa session failed'));
        },
        onBackgroundError: (error) => {
          if (!current()) return;
          this.logger.warn({ err: error }, 'Alexa background error');
          this.lastError = error.message;
        },
      });

      if (!current()) {
        connection.stop();
        return;
      }
      this.connection = connection;
      this.state = 'connected';
      this.loginUrl = null;
      if (!session) {
        this.connectedAt = this.clock.now().toISOString();
        await this.settings.set(CONNECTED_AT_KEY, this.connectedAt);
      }
      this.logger.info('Alexa connected');
    } catch (error) {
      this.fail(generation, error);
    }
  }

  private fail(generation: number, error: unknown): void {
    if (generation !== this.generation) return;
    // Only a stored session can break unnoticed; a failed interactive login is visible in the app.
    const lostConnection = this.state === 'connected' || this.state === 'connecting';
    this.lastError = error instanceof Error ? error.message : String(error);
    this.state = 'error';
    this.loginUrl = null;
    this.logger.warn({ err: error }, 'Alexa connection failed');
    if (lostConnection) void this.notifier.alert({ source: 'alexa', reason: this.lastError });
  }

  private close(): void {
    this.generation++;
    this.connection?.stop();
    this.connection = null;
    this.loginUrl = null;
  }
}

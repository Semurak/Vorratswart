import { randomBytes } from 'node:crypto';
import type {
  StockEntry,
  TelegramPreferences,
  TelegramPreferencesUpdate,
  TelegramStatus,
} from '@vorratswart/shared/contracts';
import { ERROR_CODES } from '@vorratswart/shared/contracts';
import type { Clock } from '../../core/clock.js';
import { AppError, ValidationError } from '../../core/errors.js';
import type { Logger } from '../../core/logger.js';
import type { IntegrationAlert, Notifier } from '../../core/notifier.js';
import { stripUndefined } from '../../core/object.js';
import type { SettingsService } from '../../modules/settings/settings.service.js';
import { TelegramApiError, type TelegramGateway } from './telegram.gateway.js';
import { alertMessage, allFreshMessage, digestMessage, welcomeMessage } from './telegram.messages.js';

const BOT_KEY = 'telegram.bot';
const CHAT_KEY = 'telegram.chat';
const LINK_CODE_KEY = 'telegram.linkCode';
const PREFERENCES_KEY = 'telegram.preferences';
const LAST_DIGEST_KEY = 'telegram.lastDigestDate';

const DEFAULT_PREFERENCES: TelegramPreferences = {
  digestEnabled: true,
  digestHour: 8,
  alertsEnabled: true,
};

const TICK_MS = 60_000;
/** Wait after a failed daily message before trying again. */
const RETRY_MS = 15 * 60_000;

interface StoredBot {
  token: string;
  username: string;
}

interface StoredChat {
  id: number;
  name: string;
  /** Missing in chats linked before groups were supported. */
  isGroup?: boolean;
}

interface Target {
  token: string;
  chat: StoredChat;
}

const GROUP_CHAT_TYPES = new Set(['group', 'supergroup']);

/**
 * True for the link message. In groups Telegram addresses commands to the bot
 * (`/start@vorrat_bot CODE`); a different bot name is ignored.
 */
export function isLinkCommand(text: string | null, code: string, botName: string): boolean {
  const match = /^\/start(?:@(\w+))?\s+(\S+)$/.exec(text?.trim() ?? '');
  if (!match) return false;
  const [, addressee, sentCode] = match;
  return sentCode === code && (!addressee || addressee.toLowerCase() === botName.toLowerCase());
}

export interface TelegramServiceOptions {
  /** Link in the daily message. */
  appUrl: string;
  dueSoonDays: number;
}

/** Source of the entries in the daily message (the stock module). */
export interface DigestSource {
  activeEntries(): Promise<StockEntry[]>;
}

/**
 * Telegram bot for the daily best-before message and integration alerts.
 *
 * Linking: the user enters the token from @BotFather, then opens the bot through a deep link,
 * either in a private chat (`?start=<code>`) or by adding it to a group (`?startgroup=<code>`).
 * The service reads the resulting `/start <code>` message with getUpdates and stores the chat.
 * A group lets the whole household receive the same messages.
 * Everything is outgoing HTTPS, so the app stays unreachable from the internet.
 */
export class TelegramService implements Notifier {
  private timer: ReturnType<typeof setInterval> | undefined;
  private running = false;
  private retryAt = 0;
  private lastError: string | null = null;

  constructor(
    private readonly gateway: TelegramGateway,
    private readonly settings: SettingsService,
    private readonly digestSource: DigestSource,
    private readonly clock: Clock,
    private readonly logger: Logger,
    private readonly options: TelegramServiceOptions,
  ) {}

  async status(): Promise<TelegramStatus> {
    const [bot, chat, code, preferences, lastDigestDate] = await Promise.all([
      this.settings.get<StoredBot>(BOT_KEY),
      this.settings.get<StoredChat>(CHAT_KEY),
      this.settings.get<string>(LINK_CODE_KEY),
      this.preferences(),
      this.settings.get<string>(LAST_DIGEST_KEY),
    ]);
    const state = !bot ? 'disconnected' : chat ? 'connected' : 'awaiting_chat';
    const linking = state === 'awaiting_chat' && bot && code ? { bot, code } : null;
    const botUrl = linking ? `https://t.me/${encodeURIComponent(linking.bot.username)}` : null;
    return {
      state,
      botName: bot?.username ?? null,
      linkUrl: linking ? `${botUrl}?start=${linking.code}` : null,
      groupLinkUrl: linking ? `${botUrl}?startgroup=${linking.code}` : null,
      linkCode: linking?.code ?? null,
      chatName: chat?.name ?? null,
      chatIsGroup: chat?.isGroup ?? false,
      preferences,
      lastDigestDate: lastDigestDate ?? null,
      error: this.lastError,
    };
  }

  /** Checks the token and waits for the user to start the bot. */
  async connect(token: string): Promise<TelegramStatus> {
    const bot = await this.request(() => this.gateway.getMe(token));
    await this.settings.set(BOT_KEY, { token, username: bot.username } satisfies StoredBot, {
      secret: true,
    });
    await this.settings.set(LINK_CODE_KEY, randomBytes(9).toString('base64url'));
    await this.settings.delete(CHAT_KEY);
    this.lastError = null;
    return this.status();
  }

  /**
   * Looks for the link message from a deep link, in a private chat or a group.
   * Called repeatedly by the app while linking.
   */
  async link(): Promise<TelegramStatus> {
    const bot = await this.settings.get<StoredBot>(BOT_KEY);
    const code = await this.settings.get<string>(LINK_CODE_KEY);
    const chat = await this.settings.get<StoredChat>(CHAT_KEY);
    if (!bot || !code || chat) return this.status();

    const updates = await this.request(() => this.gateway.getUpdates(bot.token));
    const match = updates.findLast((u) => u.chat && isLinkCommand(u.text, code, bot.username));
    if (updates.length > 0) {
      // Confirm the updates so they are not delivered again.
      const lastId = Math.max(...updates.map((u) => u.updateId));
      await this.request(() => this.gateway.getUpdates(bot.token, lastId + 1));
    }
    if (match?.chat) {
      const linked: StoredChat = {
        id: match.chat.id,
        name: match.chat.name,
        isGroup: GROUP_CHAT_TYPES.has(match.chat.type),
      };
      await this.settings.set(CHAT_KEY, linked);
      await this.settings.delete(LINK_CODE_KEY);
      await this.request(() => this.send({ token: bot.token, chat: linked }, welcomeMessage(linked.isGroup ?? false)));
      this.logger.info({ group: linked.isGroup }, 'Telegram chat linked');
    }
    return this.status();
  }

  async disconnect(): Promise<TelegramStatus> {
    await Promise.all(
      [BOT_KEY, CHAT_KEY, LINK_CODE_KEY, LAST_DIGEST_KEY].map((key) => this.settings.delete(key)),
    );
    this.lastError = null;
    return this.status();
  }

  async updatePreferences(update: TelegramPreferencesUpdate): Promise<TelegramStatus> {
    const next = { ...(await this.preferences()), ...stripUndefined(update) };
    await this.settings.set(PREFERENCES_KEY, next);
    return this.status();
  }

  /** Sends the current daily message right away (or an "all fresh" note). */
  async sendTest(): Promise<void> {
    const target = await this.target();
    if (!target) throw new ValidationError('Telegram is not connected');
    const message = (await this.buildDigest()) ?? allFreshMessage(this.options.dueSoonDays);
    await this.request(() => this.send(target, message));
    this.lastError = null;
  }

  /** Sends the daily message once per day after the configured hour. Returns true if sent. */
  async runDigestIfDue(): Promise<boolean> {
    if (this.running || this.clock.now().getTime() < this.retryAt) return false;
    this.running = true;
    try {
      const preferences = await this.preferences();
      if (!preferences.digestEnabled || this.clock.hour() < preferences.digestHour) return false;
      const today = this.clock.today();
      if ((await this.settings.get<string>(LAST_DIGEST_KEY)) === today) return false;
      const target = await this.target();
      if (!target) return false;

      const message = await this.buildDigest();
      if (message) await this.send(target, message);
      await this.settings.set(LAST_DIGEST_KEY, today);
      this.lastError = null;
      return message !== null;
    } catch (error) {
      this.lastError = error instanceof Error ? error.message : String(error);
      this.retryAt = this.clock.now().getTime() + RETRY_MS;
      this.logger.warn({ err: error }, 'Telegram daily message failed');
      return false;
    } finally {
      this.running = false;
    }
  }

  async alert(alert: IntegrationAlert): Promise<void> {
    try {
      const preferences = await this.preferences();
      const target = await this.target();
      if (!target || !preferences.alertsEnabled) return;
      await this.send(target, alertMessage(alert));
    } catch (error) {
      this.logger.warn({ err: error }, 'Telegram alert failed');
    }
  }

  start(): void {
    this.stop();
    this.timer = setInterval(() => void this.runDigestIfDue(), TICK_MS);
    this.timer.unref();
    void this.runDigestIfDue();
  }

  stop(): void {
    clearInterval(this.timer);
    this.timer = undefined;
  }

  private async preferences(): Promise<TelegramPreferences> {
    const stored = await this.settings.get<Partial<TelegramPreferences>>(PREFERENCES_KEY);
    return { ...DEFAULT_PREFERENCES, ...stored };
  }

  private async target(): Promise<Target | null> {
    const [bot, chat] = await Promise.all([
      this.settings.get<StoredBot>(BOT_KEY),
      this.settings.get<StoredChat>(CHAT_KEY),
    ]);
    return bot && chat ? { token: bot.token, chat } : null;
  }

  /**
   * Sends a message. When Telegram upgraded the group to a supergroup, the chat id changes:
   * the new id is stored and the message is sent again.
   */
  private async send(target: Target, html: string): Promise<void> {
    try {
      await this.gateway.sendMessage(target.token, target.chat.id, html);
    } catch (error) {
      const newId = error instanceof TelegramApiError ? error.migrateToChatId : undefined;
      if (newId === undefined) throw error;
      const chat: StoredChat = { ...target.chat, id: newId, isGroup: true };
      await this.settings.set(CHAT_KEY, chat);
      this.logger.info('Telegram group was upgraded to a supergroup; chat id updated');
      await this.gateway.sendMessage(target.token, newId, html);
    }
  }

  private async buildDigest(): Promise<string | null> {
    const entries = await this.digestSource.activeEntries();
    return digestMessage(entries, { today: this.clock.today(), appUrl: this.options.appUrl });
  }

  /** Runs a Telegram call on behalf of a request and maps failures to API errors. */
  private async request<T>(call: () => Promise<T>): Promise<T> {
    try {
      return await call();
    } catch (error) {
      if (error instanceof TelegramApiError) {
        this.lastError = error.message;
        if (error.status === 401 || error.status === 404) {
          throw new AppError(400, ERROR_CODES.credentialsRejected, 'Telegram rejected the bot token');
        }
        throw new AppError(502, ERROR_CODES.integrationFailed, `Telegram request failed: ${error.message}`);
      }
      throw error;
    }
  }
}

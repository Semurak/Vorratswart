import {
  TelegramApiError,
  type TelegramBot,
  type TelegramGateway,
  type TelegramUpdate,
} from '../src/integrations/telegram/telegram.gateway.js';

export const FAKE_TELEGRAM_TOKEN = '123456789:AAFakeTokenFakeTokenFakeTokenFake12';

/** In-memory Telegram. Records sent messages and serves queued updates. */
export class FakeTelegramGateway implements TelegramGateway {
  readonly sent: { chatId: number; html: string }[] = [];
  updates: TelegramUpdate[] = [];
  failSend = false;
  /** Simulates a group that Telegram upgraded to a supergroup with a new chat id. */
  upgradedGroups = new Map<number, number>();

  async getMe(token: string): Promise<TelegramBot> {
    if (token !== FAKE_TELEGRAM_TOKEN) throw new TelegramApiError('Unauthorized', 401);
    return { id: 123456789, username: 'vorrat_test_bot' };
  }

  async getUpdates(_token: string, offset?: number): Promise<TelegramUpdate[]> {
    if (offset !== undefined) this.updates = this.updates.filter((u) => u.updateId >= offset);
    return [...this.updates];
  }

  async sendMessage(_token: string, chatId: number, html: string): Promise<void> {
    if (this.failSend) throw new TelegramApiError('Too Many Requests', 429);
    const upgradedTo = this.upgradedGroups.get(chatId);
    if (upgradedTo !== undefined) {
      throw new TelegramApiError('Bad Request: group chat was upgraded to a supergroup chat', 400, upgradedTo);
    }
    this.sent.push({ chatId, html });
  }

  /** Simulates the user opening the private deep link. */
  startChat(code: string, chatId = 42, name = 'Max'): void {
    this.push({ id: chatId, type: 'private', name }, `/start ${code}`);
  }

  /** Simulates adding the bot to a group through the startgroup deep link. */
  startGroup(code: string, chatId = -1001, name = 'Haushalt', botName = 'vorrat_test_bot'): void {
    this.push({ id: chatId, type: 'group', name }, `/start@${botName} ${code}`);
  }

  private push(chat: TelegramUpdate['chat'], text: string): void {
    const updateId = (this.updates.at(-1)?.updateId ?? 100) + 1;
    this.updates.push({ updateId, chat, text });
  }
}

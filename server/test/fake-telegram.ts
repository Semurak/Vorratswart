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
    this.sent.push({ chatId, html });
  }

  /** Simulates the user opening the deep link. */
  startChat(code: string, chatId = 42, name = 'Max'): void {
    const updateId = (this.updates.at(-1)?.updateId ?? 100) + 1;
    this.updates.push({
      updateId,
      chat: { id: chatId, type: 'private', name },
      text: `/start ${code}`,
    });
  }
}

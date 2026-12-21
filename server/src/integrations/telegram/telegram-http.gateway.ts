import {
  TelegramApiError,
  type TelegramBot,
  type TelegramChat,
  type TelegramGateway,
  type TelegramUpdate,
} from './telegram.gateway.js';

const API_BASE = 'https://api.telegram.org';
const TIMEOUT_MS = 10_000;

interface ApiResponse<T> {
  ok: boolean;
  result?: T;
  description?: string;
  error_code?: number;
  parameters?: { migrate_to_chat_id?: number };
}

interface RawChat {
  id: number;
  type: string;
  title?: string;
  first_name?: string;
  last_name?: string;
  username?: string;
}

interface RawUpdate {
  update_id: number;
  message?: { chat: RawChat; text?: string };
}

function toChat(chat: RawChat): TelegramChat {
  const person = [chat.first_name, chat.last_name].filter(Boolean).join(' ');
  return {
    id: chat.id,
    type: chat.type,
    name: chat.title || person || chat.username || String(chat.id),
  };
}

/** Telegram Bot API over HTTPS. Only outgoing requests; no webhook needed. */
export class HttpTelegramGateway implements TelegramGateway {
  async getMe(token: string): Promise<TelegramBot> {
    const me = await this.call<{ id: number; username?: string }>(token, 'getMe', {});
    return { id: me.id, username: me.username ?? String(me.id) };
  }

  async getUpdates(token: string, offset?: number): Promise<TelegramUpdate[]> {
    const updates = await this.call<RawUpdate[]>(token, 'getUpdates', {
      ...(offset === undefined ? {} : { offset }),
      timeout: 0,
      allowed_updates: ['message'],
    });
    return updates.map((u) => ({
      updateId: u.update_id,
      chat: u.message ? toChat(u.message.chat) : null,
      text: u.message?.text ?? null,
    }));
  }

  async sendMessage(token: string, chatId: number, html: string): Promise<void> {
    await this.call(token, 'sendMessage', {
      chat_id: chatId,
      text: html,
      parse_mode: 'HTML',
      link_preview_options: { is_disabled: true },
    });
  }

  private async call<T>(token: string, method: string, body: object): Promise<T> {
    let response: Response;
    try {
      response = await fetch(`${API_BASE}/bot${token}/${method}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (error) {
      // Never include the URL: it contains the bot token.
      const reason = error instanceof Error ? error.message : String(error);
      throw new TelegramApiError(`Telegram not reachable: ${reason}`, 0);
    }
    const payload = (await response.json().catch(() => null)) as ApiResponse<T> | null;
    if (!payload?.ok || payload.result === undefined) {
      throw new TelegramApiError(
        payload?.description ?? `Telegram answered with HTTP ${response.status}`,
        payload?.error_code ?? response.status,
        payload?.parameters?.migrate_to_chat_id,
      );
    }
    return payload.result;
  }
}

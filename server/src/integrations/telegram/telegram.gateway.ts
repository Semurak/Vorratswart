/**
 * Boundary to the Telegram Bot API. The service only uses this interface,
 * so tests run against a fake and no request leaves the process.
 */

export interface TelegramBot {
  id: number;
  /** Username without @. */
  username: string;
}

export interface TelegramChat {
  id: number;
  type: string;
  /** Title of a group or the name of a private chat. */
  name: string;
}

export interface TelegramUpdate {
  updateId: number;
  chat: TelegramChat | null;
  text: string | null;
}

/** Telegram answered with ok=false. `status` is the HTTP status (401 = bad token). */
export class TelegramApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    /** Set when a group was upgraded to a supergroup; messages must go to this new chat id. */
    readonly migrateToChatId?: number,
  ) {
    super(message);
    this.name = 'TelegramApiError';
  }
}

export interface TelegramGateway {
  getMe(token: string): Promise<TelegramBot>;
  /** Pending messages to the bot. Updates below `offset` are confirmed and dropped by Telegram. */
  getUpdates(token: string, offset?: number): Promise<TelegramUpdate[]>;
  /** Sends a message formatted with Telegram's HTML subset. */
  sendMessage(token: string, chatId: number, html: string): Promise<void>;
}

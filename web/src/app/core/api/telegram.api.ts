import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import type { TelegramPreferencesUpdate, TelegramStatus } from '@vorratswart/shared';
import { API_BASE } from './api.config';

@Injectable({ providedIn: 'root' })
export class TelegramApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${API_BASE}/integrations/telegram`;

  status() {
    return this.http.get<TelegramStatus>(this.base);
  }

  connect(token: string) {
    return this.http.post<TelegramStatus>(`${this.base}/connect`, { token });
  }

  /** Checks whether the bot was started from the link. */
  link() {
    return this.http.post<TelegramStatus>(`${this.base}/link`, {});
  }

  updatePreferences(update: TelegramPreferencesUpdate) {
    return this.http.patch<TelegramStatus>(this.base, update);
  }

  test() {
    return this.http.post<void>(`${this.base}/test`, {});
  }

  disconnect() {
    return this.http.post<TelegramStatus>(`${this.base}/disconnect`, {});
  }
}

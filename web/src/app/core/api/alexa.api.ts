import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import type { AlexaStatus } from '@vorratswart/shared';
import { API_BASE } from './api.config';

@Injectable({ providedIn: 'root' })
export class AlexaApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${API_BASE}/integrations/alexa`;

  status() {
    return this.http.get<AlexaStatus>(this.base);
  }

  connect() {
    return this.http.post<AlexaStatus>(`${this.base}/connect`, {});
  }

  disconnect() {
    return this.http.post<AlexaStatus>(`${this.base}/disconnect`, {});
  }

  test(text: string) {
    return this.http.post<void>(`${this.base}/test`, { text });
  }
}

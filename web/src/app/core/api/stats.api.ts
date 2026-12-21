import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import type { StatsPeriod, StockStats } from '@vorratswart/shared';
import { API_BASE } from './api.config';

@Injectable({ providedIn: 'root' })
export class StatsApi {
  private readonly http = inject(HttpClient);

  get(days: StatsPeriod) {
    return this.http.get<StockStats>(`${API_BASE}/stats`, {
      params: new HttpParams().set('days', days),
    });
  }
}

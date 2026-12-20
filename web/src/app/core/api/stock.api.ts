import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import type {
  CheckoutStockInput,
  CorrectStockInput,
  Movement,
  MoveStockInput,
  StockEntry,
  StockSummary,
  StoreStockInput,
} from '@vorratswart/shared';
import { API_BASE } from './api.config';

@Injectable({ providedIn: 'root' })
export class StockApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${API_BASE}/stock`;

  list(options: { locationId?: number | null } = {}) {
    let params = new HttpParams();
    if (options.locationId) params = params.set('locationId', options.locationId);
    return this.http.get<StockEntry[]>(this.base, { params });
  }

  summary() {
    return this.http.get<StockSummary>(`${this.base}/summary`);
  }

  movements(id: number) {
    return this.http.get<Movement[]>(`${this.base}/${id}/movements`);
  }

  store(input: StoreStockInput) {
    return this.http.post<StockEntry>(this.base, input);
  }

  checkout(id: number, input: CheckoutStockInput) {
    return this.http.post<StockEntry>(`${this.base}/${id}/checkout`, input);
  }

  move(id: number, input: MoveStockInput) {
    return this.http.post<StockEntry>(`${this.base}/${id}/move`, input);
  }

  correct(id: number, input: CorrectStockInput) {
    return this.http.patch<StockEntry>(`${this.base}/${id}`, input);
  }

  undo(id: number) {
    return this.http.post<StockEntry>(`${this.base}/${id}/undo`, {});
  }
}

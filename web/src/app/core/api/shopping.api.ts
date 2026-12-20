import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import type {
  AddShoppingItemInput,
  ShoppingItem,
  UpdateShoppingItemInput,
} from '@vorratswart/shared';
import { API_BASE } from './api.config';

@Injectable({ providedIn: 'root' })
export class ShoppingApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${API_BASE}/shopping`;

  list() {
    return this.http.get<ShoppingItem[]>(this.base);
  }

  add(input: AddShoppingItemInput) {
    return this.http.post<ShoppingItem>(this.base, input);
  }

  update(id: number, input: UpdateShoppingItemInput) {
    return this.http.patch<ShoppingItem>(`${this.base}/${id}`, input);
  }

  resync(id: number) {
    return this.http.post<ShoppingItem>(`${this.base}/${id}/resync`, {});
  }

  remove(id: number) {
    return this.http.delete<void>(`${this.base}/${id}`);
  }
}

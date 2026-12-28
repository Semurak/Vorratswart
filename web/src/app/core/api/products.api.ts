import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import type { CreateProductInput, DeleteResult, Product, UpdateProductInput } from '@vorratswart/shared';
import { API_BASE } from './api.config';

@Injectable({ providedIn: 'root' })
export class ProductsApi {
  private readonly http = inject(HttpClient);

  list(options: { q?: string; includeArchived?: boolean } = {}) {
    let params = new HttpParams();
    if (options.q) params = params.set('q', options.q);
    if (options.includeArchived) params = params.set('includeArchived', 'true');
    return this.http.get<Product[]>(`${API_BASE}/products`, { params });
  }

  create(input: CreateProductInput) {
    return this.http.post<Product>(`${API_BASE}/products`, input);
  }

  update(id: number, input: UpdateProductInput) {
    return this.http.patch<Product>(`${API_BASE}/products/${id}`, input);
  }

  delete(id: number) {
    return this.http.delete<DeleteResult>(`${API_BASE}/products/${id}`);
  }
}

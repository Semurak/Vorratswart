import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import type {
  CodeInput,
  Container,
  CreateContainerInput,
  DeleteResult,
  ResolveCodeInput,
  ResolveCodeResult,
  UpdateContainerInput,
} from '@vorratswart/shared';
import { API_BASE } from './api.config';

@Injectable({ providedIn: 'root' })
export class ContainersApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${API_BASE}/containers`;

  list(options: { includeArchived?: boolean; occupied?: boolean } = {}) {
    let params = new HttpParams();
    if (options.includeArchived) params = params.set('includeArchived', 'true');
    if (options.occupied !== undefined) params = params.set('occupied', String(options.occupied));
    return this.http.get<Container[]>(this.base, { params });
  }

  get(id: number) {
    return this.http.get<Container>(`${this.base}/${id}`);
  }

  getByOwnCode(code: string) {
    return this.http.get<Container>(`${this.base}/by-own-code/${encodeURIComponent(code)}`);
  }

  resolve(input: ResolveCodeInput) {
    return this.http.post<ResolveCodeResult>(`${this.base}/resolve`, input);
  }

  create(input: CreateContainerInput) {
    return this.http.post<Container>(this.base, input);
  }

  update(id: number, input: UpdateContainerInput) {
    return this.http.patch<Container>(`${this.base}/${id}`, input);
  }

  delete(id: number) {
    return this.http.delete<DeleteResult>(`${this.base}/${id}`);
  }

  addCode(id: number, input: CodeInput) {
    return this.http.post<Container>(`${this.base}/${id}/codes`, input);
  }

  removeCode(id: number, codeId: number) {
    return this.http.delete<Container>(`${this.base}/${id}/codes/${codeId}`);
  }
}

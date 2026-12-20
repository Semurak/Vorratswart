import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import type { CreateLocationInput, Location, UpdateLocationInput } from '@vorratswart/shared';
import { API_BASE } from './api.config';

@Injectable({ providedIn: 'root' })
export class LocationsApi {
  private readonly http = inject(HttpClient);

  list() {
    return this.http.get<Location[]>(`${API_BASE}/locations`);
  }

  create(input: CreateLocationInput) {
    return this.http.post<Location>(`${API_BASE}/locations`, input);
  }

  update(id: number, input: UpdateLocationInput) {
    return this.http.patch<Location>(`${API_BASE}/locations/${id}`, input);
  }
}

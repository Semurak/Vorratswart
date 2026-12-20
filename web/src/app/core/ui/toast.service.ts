import { Injectable, signal } from '@angular/core';

export interface Toast {
  id: number;
  message: string;
  kind: 'info' | 'success' | 'error';
  action?: { label: string; run: () => void };
}

/** Short status messages at the bottom of the screen. */
@Injectable({ providedIn: 'root' })
export class ToastService {
  private nextId = 1;
  readonly toasts = signal<Toast[]>([]);

  show(message: string, kind: Toast['kind'] = 'info', action?: Toast['action'], durationMs = 4000) {
    const toast: Toast = { id: this.nextId++, message, kind, ...(action ? { action } : {}) };
    this.toasts.update((list) => [...list.slice(-2), toast]);
    if (durationMs > 0) setTimeout(() => this.dismiss(toast.id), durationMs);
  }

  success(message: string, action?: Toast['action']) {
    this.show(message, 'success', action, action ? 7000 : 3000);
  }

  error(message: string) {
    this.show(message, 'error', undefined, 6000);
  }

  dismiss(id: number) {
    this.toasts.update((list) => list.filter((t) => t.id !== id));
  }
}

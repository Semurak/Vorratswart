import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ToastService } from './toast.service';

@Component({
  selector: 'vw-toast-host',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="host" aria-live="polite">
      @for (toast of toasts.toasts(); track toast.id) {
        <div class="toast" [class]="toast.kind" role="status">
          <span>{{ toast.message }}</span>
          @if (toast.action; as action) {
            <button type="button" (click)="action.run(); toasts.dismiss(toast.id)">
              {{ action.label }}
            </button>
          }
        </div>
      }
    </div>
  `,
  styles: `
    .host {
      position: fixed;
      left: 0;
      right: 0;
      bottom: calc(var(--nav-h) + 76px + env(safe-area-inset-bottom));
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 8px;
      padding: 0 var(--gutter);
      pointer-events: none;
      z-index: 50;
    }
    .toast {
      pointer-events: auto;
      max-width: 520px;
      width: 100%;
      background: var(--ink);
      color: var(--bg);
      border-radius: var(--radius);
      padding: 12px 14px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      box-shadow: var(--shadow);
      font-size: 0.9rem;
    }
    .toast.error {
      background: var(--crit);
      color: #fff;
    }
    button {
      appearance: none;
      border: 0;
      background: transparent;
      color: inherit;
      font: 700 0.9rem var(--f-body);
      text-decoration: underline;
      cursor: pointer;
      white-space: nowrap;
    }
  `,
})
export class ToastHostComponent {
  protected readonly toasts = inject(ToastService);
}

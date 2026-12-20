import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

/** Modal sheet that slides in from the bottom, within thumb reach. */
@Component({
  selector: 'vw-bottom-sheet',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'closed.emit()' },
  template: `
    <div class="scrim" (click)="closed.emit()"></div>
    <section class="sheet" role="dialog" aria-modal="true" [attr.aria-label]="title()">
      <span class="grab" aria-hidden="true"></span>
      <h2>{{ title() }}</h2>
      <ng-content />
    </section>
  `,
  styles: `
    .scrim {
      position: fixed;
      inset: 0;
      background: var(--scrim);
      z-index: 40;
    }
    .sheet {
      position: fixed;
      left: 0;
      right: 0;
      bottom: 0;
      z-index: 41;
      max-width: 640px;
      margin: 0 auto;
      max-height: 90vh;
      overflow-y: auto;
      background: var(--surface);
      border-radius: 20px 20px 0 0;
      padding: 10px var(--gutter) calc(20px + env(safe-area-inset-bottom));
      display: flex;
      flex-direction: column;
      gap: 14px;
      animation: rise 160ms ease-out;
    }
    .grab {
      width: 40px;
      height: 4px;
      border-radius: 2px;
      background: var(--line);
      align-self: center;
    }
    @keyframes rise {
      from {
        transform: translateY(24px);
        opacity: 0.6;
      }
    }
  `,
})
export class BottomSheetComponent {
  readonly title = input.required<string>();
  readonly closed = output<void>();
}

import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { StockEntry } from '@vorratswart/shared';

/** Coloured badge for the best-before state, e.g. "seit 2 T", "morgen", "8 Mon.". */
@Component({
  selector: 'vw-expiry-badge',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span class="pill" [class]="expiry().state">{{ label() }}</span>`,
})
export class ExpiryBadgeComponent {
  readonly expiry = input.required<StockEntry['expiry']>();

  protected readonly label = computed(() => {
    const { state, daysLeft } = this.expiry();
    if (state === 'none' || daysLeft === null) return 'ohne MHD';
    if (daysLeft < 0) return `seit ${-daysLeft} T`;
    if (daysLeft === 0) return 'heute';
    if (daysLeft === 1) return 'morgen';
    if (daysLeft < 60) return `${daysLeft} Tage`;
    return `${Math.round(daysLeft / 30)} Mon.`;
  });
}

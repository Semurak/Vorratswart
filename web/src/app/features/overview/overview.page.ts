import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import type { StockEntry } from '@vorratswart/shared';
import { errorMessage } from '../../core/api/api-error';
import { LocationsApi } from '../../core/api/locations.api';
import { StockApi } from '../../core/api/stock.api';
import { ExpiryBadgeComponent } from '../../shared/expiry-badge.component';
import { QuantityPipe } from '../../shared/quantity.pipe';

interface Group {
  key: string;
  title: string;
  entries: StockEntry[];
}

/** Start page: everything in stock, soonest best-before first. */
@Component({
  selector: 'vw-overview-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, ExpiryBadgeComponent, QuantityPipe, DatePipe],
  templateUrl: './overview.page.html',
  styleUrl: './overview.page.scss',
})
export class OverviewPage {
  private readonly stockApi = inject(StockApi);
  private readonly locationsApi = inject(LocationsApi);

  protected readonly locationId = signal<number | null>(null);
  protected readonly locations = rxResource({ stream: () => this.locationsApi.list() });
  protected readonly summary = rxResource({ stream: () => this.stockApi.summary() });
  protected readonly entries = rxResource({
    params: () => ({ locationId: this.locationId() }),
    stream: ({ params }) => this.stockApi.list(params),
  });

  protected readonly error = computed(() => {
    const error = this.entries.error() ?? this.summary.error();
    return error ? errorMessage(error) : null;
  });

  protected readonly groups = computed<Group[]>(() => {
    const entries = this.entries.hasValue() ? this.entries.value() : [];
    const urgent = entries.filter((e) => e.expiry.state === 'expired');
    const soon = entries.filter((e) => e.expiry.state === 'due_soon');
    const later = entries.filter((e) => e.expiry.state === 'ok' || e.expiry.state === 'none');
    return [
      { key: 'expired', title: 'Abgelaufen', entries: urgent },
      { key: 'due_soon', title: 'Bald fällig', entries: soon },
      { key: 'later', title: 'Später', entries: later },
    ].filter((g) => g.entries.length > 0);
  });

  protected selectLocation(id: number | null): void {
    this.locationId.set(id);
  }

  protected reload(): void {
    this.entries.reload();
    this.summary.reload();
  }
}

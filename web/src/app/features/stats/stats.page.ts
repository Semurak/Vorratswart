import { DatePipe, DecimalPipe, PercentPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import type { StatsPeriod } from '@vorratswart/shared';
import { errorMessage } from '../../core/api/api-error';
import { StatsApi } from '../../core/api/stats.api';
import { QuantityPipe } from '../../shared/quantity.pipe';
import { WeeklyChartComponent } from './weekly-chart.component';

const PERIODS: { days: StatsPeriod; label: string }[] = [
  { days: 30, label: '30 Tage' },
  { days: 90, label: '3 Monate' },
  { days: 365, label: '1 Jahr' },
];

/** Consumption tracking: what was eaten, what was thrown away, how long the stock lasts. */
@Component({
  selector: 'vw-stats-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [WeeklyChartComponent, QuantityPipe, DatePipe, DecimalPipe, PercentPipe],
  templateUrl: './stats.page.html',
  styleUrl: './stats.page.scss',
})
export class StatsPage {
  private readonly api = inject(StatsApi);

  protected readonly periods = PERIODS;
  protected readonly days = signal<StatsPeriod>(90);
  protected readonly stats = rxResource({
    params: () => this.days(),
    stream: ({ params }) => this.api.get(params),
  });

  protected readonly error = computed(() => {
    const error = this.stats.error();
    return error ? errorMessage(error) : null;
  });

  protected readonly isEmpty = computed(() => {
    if (!this.stats.hasValue()) return false;
    const { totals, products, reach } = this.stats.value();
    return (
      totals.stored + totals.consumed + totals.discarded === 0 &&
      products.length === 0 &&
      reach.length === 0
    );
  });

  /** Reach shorter than this is highlighted. */
  protected readonly shortReachDays = 7;
}

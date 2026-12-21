import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import type { StatsWeek } from '@vorratswart/shared';

interface Bar {
  week: StatsWeek;
  label: string;
  total: number;
  /** Heights in percent of the plot height. */
  consumedPct: number;
  discardedPct: number;
  showTick: boolean;
}

const MAX_TICKS = 6;

/** ISO 8601 week number of a YYYY-MM-DD Monday. */
export function isoWeek(date: string): number {
  const thursday = new Date(`${date}T00:00:00Z`);
  thursday.setUTCDate(thursday.getUTCDate() + 3 - ((thursday.getUTCDay() + 6) % 7));
  const yearStart = Date.UTC(thursday.getUTCFullYear(), 0, 1);
  return 1 + Math.floor((thursday.getTime() - yearStart) / 604_800_000);
}

function shortDate(date: string): string {
  const [, month, day] = date.split('-');
  return `${day}.${month}.`;
}

/**
 * Stacked weekly bars: eaten (bottom) and thrown away (top).
 * Hover or tap a bar to read its numbers; without interaction the latest week is shown.
 */
@Component({
  selector: 'vw-weekly-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="legend small" aria-hidden="true">
      <span><i class="swatch consumed"></i>Aufgegessen</span>
      <span><i class="swatch discarded"></i>Weggeworfen</span>
    </div>

    @if (readout(); as bar) {
      <p class="readout small" aria-live="polite">
        <b>KW {{ bar.label }}</b>&ngsp;<span class="muted">ab {{ shortDate(bar.week.weekStart) }}</span>
        · {{ bar.week.consumed }} aufgegessen · {{ bar.week.discarded }} weggeworfen
      </p>
    }

    <div class="plot" (pointerleave)="active.set(null)">
      <span class="max small muted tabular" aria-hidden="true">{{ max() }}</span>
      <div class="bars" role="list" aria-label="Geleerte Behälter pro Woche">
        @for (bar of bars(); track bar.week.weekStart; let i = $index) {
          <button
            type="button"
            role="listitem"
            class="bar"
            [class.active]="active() === i"
            [attr.aria-label]="'KW ' + bar.label + ': ' + bar.week.consumed + ' aufgegessen, ' + bar.week.discarded + ' weggeworfen'"
            (pointerenter)="active.set(i)"
            (focus)="active.set(i)"
            (click)="active.set(i)"
          >
            <span class="stack">
              @if (bar.week.discarded > 0) {
                <span class="seg discarded" [style.height.%]="bar.discardedPct"></span>
              }
              @if (bar.week.consumed > 0) {
                <span class="seg consumed" [style.height.%]="bar.consumedPct"></span>
              }
            </span>
          </button>
        }
      </div>
    </div>
    <div class="ticks small muted" aria-hidden="true">
      @for (bar of bars(); track bar.week.weekStart) {
        <span>{{ bar.showTick ? shortDate(bar.week.weekStart) : '' }}</span>
      }
    </div>
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .legend {
      display: flex;
      gap: 14px;
      color: var(--muted);
    }
    .legend span {
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    .swatch {
      width: 10px;
      height: 10px;
      border-radius: 3px;
      display: inline-block;
    }
    .consumed {
      background: var(--chart-consumed);
    }
    .discarded {
      background: var(--chart-discarded);
    }
    .readout {
      min-height: 1.4em;
    }
    .plot {
      position: relative;
      height: 140px;
      border-top: 1px dashed var(--line);
      border-bottom: 1px solid var(--line);
      padding-top: 4px;
    }
    .max {
      position: absolute;
      top: -0.75em;
      right: 0;
      background: var(--surface);
      padding-left: 4px;
      line-height: 1.5;
    }
    .bars,
    .ticks {
      display: flex;
      gap: 2px;
      height: 100%;
    }
    .bar {
      appearance: none;
      flex: 1 1 0;
      min-width: 0;
      height: 100%;
      border: 0;
      padding: 0 1px;
      background: transparent;
      cursor: pointer;
      border-radius: 4px 4px 0 0;
      display: flex;
      align-items: flex-end;
    }
    .bar.active {
      background: var(--surface-2);
    }
    .stack {
      width: 100%;
      max-width: 22px;
      margin: 0 auto;
      height: 100%;
      display: flex;
      flex-direction: column;
      justify-content: flex-end;
      gap: 2px;
    }
    .seg {
      display: block;
      width: 100%;
      min-height: 3px;
    }
    .seg:first-child {
      border-radius: 4px 4px 0 0;
    }
    .ticks {
      height: auto;
    }
    .ticks span {
      flex: 1 1 0;
      min-width: 0;
      overflow: visible;
      white-space: nowrap;
      font-size: 0.68rem;
    }
  `,
})
export class WeeklyChartComponent {
  readonly weeks = input.required<StatsWeek[]>();

  protected readonly active = signal<number | null>(null);
  protected readonly shortDate = shortDate;

  protected readonly max = computed(() =>
    Math.max(1, ...this.weeks().map((w) => w.consumed + w.discarded)),
  );

  protected readonly bars = computed<Bar[]>(() => {
    const weeks = this.weeks();
    const max = this.max();
    const step = Math.max(1, Math.ceil(weeks.length / MAX_TICKS));
    return weeks.map((week, i) => ({
      week,
      label: String(isoWeek(week.weekStart)),
      total: week.consumed + week.discarded,
      consumedPct: (week.consumed / max) * 100,
      discardedPct: (week.discarded / max) * 100,
      showTick: (weeks.length - 1 - i) % step === 0,
    }));
  });

  protected readonly readout = computed(() => {
    const bars = this.bars();
    return bars[this.active() ?? bars.length - 1] ?? null;
  });
}

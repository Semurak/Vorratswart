import { ChangeDetectionStrategy, Component, inject, input, output, signal, type OnInit } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import type { StockEntry } from '@vorratswart/shared';
import { errorMessage } from '../../core/api/api-error';
import { LocationsApi } from '../../core/api/locations.api';
import { StockApi } from '../../core/api/stock.api';
import { ToastService } from '../../core/ui/toast.service';
import { BottomSheetComponent } from '../../shared/bottom-sheet.component';

/** Moves the content to another location, optionally with a new best-before date. */
@Component({
  selector: 'vw-move-sheet',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BottomSheetComponent, FormsModule],
  template: `
    <vw-bottom-sheet title="Umlagern" (closed)="closed.emit()">
      <div class="field">
        <label for="target">Neuer Lagerort</label>
        <select id="target" class="input" [ngModel]="locationId()" (ngModelChange)="locationId.set($event)">
          @for (location of locations.value() ?? []; track location.id) {
            <option [ngValue]="location.id">{{ location.name }}</option>
          }
        </select>
      </div>
      <div class="field">
        <label for="mhd">MHD</label>
        <input id="mhd" class="input" type="date" [ngModel]="bestBefore()" (ngModelChange)="bestBefore.set($event)" />
        <span class="hint">Beim Einfrieren verlängert sich die Haltbarkeit meist.</span>
      </div>
      <button type="button" class="btn block" [disabled]="saving() || !locationId()" (click)="submit()">
        Umlagern
      </button>
    </vw-bottom-sheet>
  `,
})
export class MoveSheetComponent implements OnInit {
  private readonly stockApi = inject(StockApi);
  private readonly locationsApi = inject(LocationsApi);
  private readonly toasts = inject(ToastService);

  readonly entry = input.required<StockEntry>();
  readonly done = output<StockEntry>();
  readonly closed = output<void>();

  protected readonly locations = rxResource({ stream: () => this.locationsApi.list() });
  protected readonly locationId = signal<number | null>(null);
  protected readonly bestBefore = signal<string>('');
  protected readonly saving = signal(false);

  ngOnInit(): void {
    this.locationId.set(this.entry().locationId);
    this.bestBefore.set(this.entry().bestBefore ?? '');
  }

  protected async submit(): Promise<void> {
    const locationId = this.locationId();
    if (!locationId) return;
    this.saving.set(true);
    try {
      const entry = await firstValueFrom(
        this.stockApi.move(this.entry().id, { locationId, bestBefore: this.bestBefore() || null }),
      );
      this.done.emit(entry);
    } catch (error) {
      this.toasts.error(errorMessage(error));
    } finally {
      this.saving.set(false);
    }
  }
}

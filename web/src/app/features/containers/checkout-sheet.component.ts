import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { UNIT_LABELS, type StockEntry } from '@vorratswart/shared';
import { errorMessage } from '../../core/api/api-error';
import { StockApi } from '../../core/api/stock.api';
import { ToastService } from '../../core/ui/toast.service';
import { BottomSheetComponent } from '../../shared/bottom-sheet.component';
import { QuantityPipe } from '../../shared/quantity.pipe';

type Mode = 'consumed' | 'partial' | 'discarded';

/** Checks out the content of a container, fully or partially. */
@Component({
  selector: 'vw-checkout-sheet',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BottomSheetComponent, FormsModule, QuantityPipe],
  template: `
    <vw-bottom-sheet [title]="entry().product.name + ' ausbuchen'" (closed)="closed.emit()">
      <p class="small muted">Im Behälter: {{ entry().quantity | quantity: entry().unit }}</p>

      <div class="segmented" role="group" aria-label="Art">
        <button type="button" [attr.aria-pressed]="mode() === 'consumed'" (click)="mode.set('consumed')">
          Verbraucht
        </button>
        <button type="button" [attr.aria-pressed]="mode() === 'partial'" (click)="mode.set('partial')">
          Teilweise
        </button>
        <button type="button" [attr.aria-pressed]="mode() === 'discarded'" (click)="mode.set('discarded')">
          Weggeworfen
        </button>
      </div>

      @if (mode() === 'partial') {
        <div class="field">
          <label for="take">Entnommen ({{ unitLabel() }})</label>
          <input
            id="take"
            class="input tabular"
            type="number"
            inputmode="decimal"
            min="0"
            [max]="entry().quantity"
            step="any"
            [ngModel]="quantity()"
            (ngModelChange)="quantity.set($event)"
          />
          @if (!partialValid()) {
            <span class="error">Mehr als 0 und weniger als {{ entry().quantity | quantity: entry().unit }}</span>
          }
        </div>
      }

      <button type="button" class="btn block" [class.danger]="mode() === 'discarded'" [disabled]="saving() || !partialValid()" (click)="submit()">
        {{ mode() === 'discarded' ? 'Wegwerfen' : 'Ausbuchen' }}
      </button>
    </vw-bottom-sheet>
  `,
})
export class CheckoutSheetComponent {
  private readonly stockApi = inject(StockApi);
  private readonly toasts = inject(ToastService);

  readonly entry = input.required<StockEntry>();
  readonly done = output<StockEntry>();
  readonly closed = output<void>();

  protected readonly mode = signal<Mode>('consumed');
  protected readonly quantity = signal<number | null>(1);
  protected readonly saving = signal(false);
  protected readonly unitLabel = computed(() => UNIT_LABELS[this.entry().unit].plural);

  protected readonly partialValid = computed(() => {
    if (this.mode() !== 'partial') return true;
    const q = Number(this.quantity());
    return q > 0 && q < this.entry().quantity;
  });

  protected async submit(): Promise<void> {
    this.saving.set(true);
    const mode = this.mode();
    try {
      const entry = await firstValueFrom(
        this.stockApi.checkout(this.entry().id, {
          kind: mode === 'discarded' ? 'discarded' : 'consumed',
          ...(mode === 'partial' ? { quantity: Number(this.quantity()) } : {}),
        }),
      );
      this.done.emit(entry);
    } catch (error) {
      this.toasts.error(errorMessage(error));
    } finally {
      this.saving.set(false);
    }
  }
}

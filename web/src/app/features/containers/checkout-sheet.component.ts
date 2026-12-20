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
        <button type="button" [attr.aria-pressed]="mode() === 'consumed'" (click)="setMode('consumed')">
          Verbraucht
        </button>
        <button type="button" [attr.aria-pressed]="mode() === 'partial'" (click)="setMode('partial')">
          Teilweise
        </button>
        <button type="button" [attr.aria-pressed]="mode() === 'discarded'" (click)="setMode('discarded')">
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

      <label class="toggle">
        <span>
          <b>Auf die Einkaufsliste</b>
          <span class="small muted">Wird an Alexa gesendet, wenn verbunden</span>
        </span>
        <input type="checkbox" role="switch" [ngModel]="addToList()" (ngModelChange)="addToList.set($event)" />
      </label>
      @if (addToList()) {
        <div class="field">
          <label for="shop-name">Name auf der Liste</label>
          <input id="shop-name" class="input" [ngModel]="shoppingName()" (ngModelChange)="shoppingName.set($event)" [placeholder]="entry().product.name" />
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
  /** Default on: a used-up product usually needs to be bought again. */
  protected readonly addToList = signal(true);
  protected readonly shoppingName = signal('');
  protected readonly unitLabel = computed(() => UNIT_LABELS[this.entry().unit].plural);

  protected readonly partialValid = computed(() => {
    if (this.mode() !== 'partial') return true;
    const q = Number(this.quantity());
    return q > 0 && q < this.entry().quantity;
  });

  /** A partial checkout usually leaves enough, so it does not go on the list by default. */
  protected setMode(mode: Mode): void {
    this.mode.set(mode);
    this.addToList.set(mode !== 'partial');
  }

  protected async submit(): Promise<void> {
    this.saving.set(true);
    const mode = this.mode();
    try {
      const entry = await firstValueFrom(
        this.stockApi.checkout(this.entry().id, {
          kind: mode === 'discarded' ? 'discarded' : 'consumed',
          addToShoppingList: this.addToList(),
          ...(this.addToList() && this.shoppingName().trim()
            ? { shoppingName: this.shoppingName().trim() }
            : {}),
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

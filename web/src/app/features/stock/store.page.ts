import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  numberAttribute,
  signal,
} from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { UNITS, UNIT_LABELS, addDays, todayIn, type Product, type Unit } from '@vorratswart/shared';
import { errorMessage } from '../../core/api/api-error';
import { ContainersApi } from '../../core/api/containers.api';
import { LocationsApi } from '../../core/api/locations.api';
import { ProductsApi } from '../../core/api/products.api';
import { StockApi } from '../../core/api/stock.api';
import { ToastService } from '../../core/ui/toast.service';

const TIME_ZONE = 'Europe/Berlin';

/** Fills an empty container. The best-before date is suggested from the product's shelf life. */
@Component({
  selector: 'vw-store-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink, DatePipe],
  templateUrl: './store.page.html',
})
export class StorePage {
  private readonly stockApi = inject(StockApi);
  private readonly containersApi = inject(ContainersApi);
  private readonly productsApi = inject(ProductsApi);
  private readonly locationsApi = inject(LocationsApi);
  private readonly router = inject(Router);
  private readonly toasts = inject(ToastService);

  readonly id = input.required({ transform: numberAttribute });

  protected readonly units = UNITS;
  protected readonly unitLabels = UNIT_LABELS;
  protected readonly saving = signal(false);
  protected readonly container = rxResource({
    params: () => ({ id: this.id() }),
    stream: ({ params }) => this.containersApi.get(params.id),
  });
  protected readonly products = rxResource({ stream: () => this.productsApi.list() });
  protected readonly locations = rxResource({ stream: () => this.locationsApi.list() });

  private readonly today = todayIn(TIME_ZONE);

  protected readonly form = inject(FormBuilder).nonNullable.group({
    productName: ['', [Validators.required, Validators.maxLength(120)]],
    quantity: [1, [Validators.required, Validators.min(0.001)]],
    unit: ['portion' as Unit, Validators.required],
    locationId: [null as number | null],
    storedAt: [this.today, Validators.required],
    bestBefore: [''],
  });

  private readonly productName = toSignal(this.form.controls.productName.valueChanges, {
    initialValue: '',
  });

  /** The catalogue product matching the typed name, if any. */
  protected readonly matchedProduct = computed<Product | undefined>(() => {
    const name = this.productName().trim().toLowerCase();
    const list = this.products.hasValue() ? this.products.value() : [];
    return name ? list.find((p) => p.name.toLowerCase() === name) : undefined;
  });

  /** Quick picks below the product field (first entries of the catalogue). */
  protected readonly suggestions = computed(() =>
    (this.products.hasValue() ? this.products.value() : []).slice(0, 6),
  );

  constructor() {
    // Default location from the container.
    effect(() => {
      if (!this.container.hasValue()) return;
      const fallback = this.container.value().defaultLocationId;
      if (this.form.controls.locationId.pristine) {
        this.form.controls.locationId.setValue(fallback);
      }
    });

    // Unit and best-before suggestion from the selected product.
    effect(() => {
      const product = this.matchedProduct();
      if (!product) return;
      if (this.form.controls.unit.pristine) this.form.controls.unit.setValue(product.defaultUnit);
      if (this.form.controls.bestBefore.pristine && product.shelfLifeDays !== null) {
        this.form.controls.bestBefore.setValue(
          addDays(this.form.controls.storedAt.value, product.shelfLifeDays),
        );
      }
    });
  }

  protected pick(product: Product): void {
    this.form.controls.productName.setValue(product.name);
  }

  protected async submit(): Promise<void> {
    if (this.form.invalid || this.saving()) return;
    this.saving.set(true);
    const value = this.form.getRawValue();
    const product = this.matchedProduct();
    try {
      await firstValueFrom(
        this.stockApi.store({
          containerId: this.id(),
          ...(product ? { productId: product.id } : { productName: value.productName.trim() }),
          quantity: Number(value.quantity),
          unit: value.unit,
          locationId: value.locationId,
          storedAt: value.storedAt,
          // Empty field: let the server derive it from the shelf life (or none).
          ...(value.bestBefore ? { bestBefore: value.bestBefore } : {}),
        }),
      );
      this.toasts.success(`${value.productName} eingelagert`);
      await this.router.navigate(['/containers', this.id()], { replaceUrl: true });
    } catch (error) {
      this.toasts.error(errorMessage(error));
    } finally {
      this.saving.set(false);
    }
  }
}

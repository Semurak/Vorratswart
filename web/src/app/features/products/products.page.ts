import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { UNITS, UNIT_LABELS, type Product, type Unit } from '@vorratswart/shared';
import { errorMessage } from '../../core/api/api-error';
import { ProductsApi } from '../../core/api/products.api';
import { ToastService } from '../../core/ui/toast.service';
import { BottomSheetComponent } from '../../shared/bottom-sheet.component';
import { DeleteButtonComponent } from '../../shared/delete-button.component';

/** Product catalogue: names, typical shelf life and default unit. */
@Component({
  selector: 'vw-products-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, ReactiveFormsModule, BottomSheetComponent, DeleteButtonComponent],
  templateUrl: './products.page.html',
})
export class ProductsPage {
  private readonly api = inject(ProductsApi);
  private readonly toasts = inject(ToastService);

  protected readonly units = UNITS;
  protected readonly unitLabels = UNIT_LABELS;
  protected readonly query = signal('');
  protected readonly showArchived = signal(false);
  protected readonly products = rxResource({
    params: () => ({ includeArchived: this.showArchived() }),
    stream: ({ params }) => this.api.list(params),
  });
  protected readonly editing = signal<Product | 'new' | null>(null);
  protected readonly saving = signal(false);

  protected readonly visible = computed(() => {
    const q = this.query().trim().toLowerCase();
    const list = this.products.hasValue() ? this.products.value() : [];
    return q ? list.filter((p) => p.name.toLowerCase().includes(q)) : list;
  });

  protected readonly form = inject(FormBuilder).nonNullable.group({
    name: ['', [Validators.required, Validators.maxLength(120)]],
    shelfLifeDays: [null as number | null, [Validators.min(0)]],
    defaultUnit: ['portion' as Unit],
    shoppingName: [''],
    isArchived: [false],
  });

  protected open(product: Product | 'new'): void {
    this.form.reset();
    if (product !== 'new') {
      this.form.setValue({
        name: product.name,
        shelfLifeDays: product.shelfLifeDays,
        defaultUnit: product.defaultUnit,
        shoppingName: product.shoppingName ?? '',
        isArchived: product.isArchived,
      });
    }
    this.editing.set(product);
  }

  protected async remove(product: Product): Promise<void> {
    this.saving.set(true);
    try {
      await firstValueFrom(this.api.delete(product.id));
      this.editing.set(null);
      this.products.reload();
      this.toasts.success('Produkt gelöscht');
    } catch (error) {
      this.toasts.error(errorMessage(error));
    } finally {
      this.saving.set(false);
    }
  }

  protected async save(): Promise<void> {
    const target = this.editing();
    if (!target || this.form.invalid) return;
    this.saving.set(true);
    const value = this.form.getRawValue();
    const payload = {
      name: value.name,
      shelfLifeDays: value.shelfLifeDays === null ? null : Number(value.shelfLifeDays),
      defaultUnit: value.defaultUnit,
      shoppingName: value.shoppingName.trim() || null,
    };
    try {
      if (target === 'new') {
        await firstValueFrom(this.api.create(payload));
      } else {
        await firstValueFrom(this.api.update(target.id, { ...payload, isArchived: value.isArchived }));
      }
      this.editing.set(null);
      this.products.reload();
      this.toasts.success('Gespeichert');
    } catch (error) {
      this.toasts.error(errorMessage(error));
    } finally {
      this.saving.set(false);
    }
  }
}

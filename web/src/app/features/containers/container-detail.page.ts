import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  numberAttribute,
  signal,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { CODE_TYPE_LABELS, type ContainerCode, type StockEntry } from '@vorratswart/shared';
import { errorMessage } from '../../core/api/api-error';
import { ContainersApi } from '../../core/api/containers.api';
import { StockApi } from '../../core/api/stock.api';
import { NfcService } from '../../core/nfc/nfc.service';
import { ToastService } from '../../core/ui/toast.service';
import { ExpiryBadgeComponent } from '../../shared/expiry-badge.component';
import { QuantityPipe } from '../../shared/quantity.pipe';
import { CheckoutSheetComponent } from './checkout-sheet.component';
import { EditSheetComponent } from './edit-sheet.component';
import { MoveSheetComponent } from './move-sheet.component';

type Sheet = 'checkout' | 'move' | 'edit' | null;

/** A container with its content, the booking actions and its codes. */
@Component({
  selector: 'vw-container-detail-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    DatePipe,
    ExpiryBadgeComponent,
    QuantityPipe,
    CheckoutSheetComponent,
    EditSheetComponent,
    MoveSheetComponent,
  ],
  templateUrl: './container-detail.page.html',
  styleUrl: './container-detail.page.scss',
})
export class ContainerDetailPage {
  private readonly containersApi = inject(ContainersApi);
  private readonly stockApi = inject(StockApi);
  private readonly toasts = inject(ToastService);
  private readonly router = inject(Router);
  protected readonly nfc = inject(NfcService);

  readonly id = input.required({ transform: numberAttribute });

  protected readonly codeLabels = CODE_TYPE_LABELS;
  protected readonly sheet = signal<Sheet>(null);
  protected readonly writingTag = signal(false);
  protected readonly container = rxResource({
    params: () => ({ id: this.id() }),
    stream: ({ params }) => this.containersApi.get(params.id),
  });

  protected message(error: unknown): string {
    return errorMessage(error);
  }

  protected onCheckedOut(entry: StockEntry): void {
    this.sheet.set(null);
    this.container.reload();
    const text = entry.status === 'active' ? 'Teilweise ausgebucht' : 'Ausgebucht, Behälter ist frei';
    this.toasts.success(text, { label: 'Rückgängig', run: () => void this.undo(entry.id) });
  }

  protected onMoved(): void {
    this.sheet.set(null);
    this.container.reload();
    this.toasts.success('Umgelagert');
  }

  protected onEdited(): void {
    this.sheet.set(null);
    this.container.reload();
    this.toasts.success('Gespeichert');
  }

  protected onDeleted(): void {
    this.toasts.success('Behälter gelöscht');
    void this.router.navigate(['/containers'], { replaceUrl: true });
  }

  protected async undo(entryId: number): Promise<void> {
    try {
      await firstValueFrom(this.stockApi.undo(entryId));
      this.container.reload();
      this.toasts.success('Rückgängig gemacht');
    } catch (error) {
      this.toasts.error(errorMessage(error));
    }
  }

  protected async writeTag(url: string): Promise<void> {
    this.writingTag.set(true);
    const abort = new AbortController();
    const timeout = setTimeout(() => abort.abort(), 30_000);
    try {
      await this.nfc.writeUrl(url, abort.signal);
      this.toasts.success('NFC-Tag beschrieben');
    } catch (error) {
      const aborted = error instanceof DOMException && error.name === 'AbortError';
      this.toasts.error(aborted ? 'Kein Tag erkannt. Versuch es noch einmal.' : 'Tag konnte nicht beschrieben werden.');
    } finally {
      clearTimeout(timeout);
      this.writingTag.set(false);
    }
  }

  protected async copy(text: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
      this.toasts.success('Adresse kopiert');
    } catch {
      this.toasts.error('Kopieren nicht möglich');
    }
  }

  protected async removeCode(code: ContainerCode): Promise<void> {
    try {
      await firstValueFrom(this.containersApi.removeCode(this.id(), code.id));
      this.container.reload();
      this.toasts.success('Code entfernt');
    } catch (error) {
      this.toasts.error(errorMessage(error));
    }
  }
}

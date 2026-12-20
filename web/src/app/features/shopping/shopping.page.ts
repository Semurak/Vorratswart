import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom, type Observable } from 'rxjs';
import type { ShoppingItem } from '@vorratswart/shared';
import { AlexaApi } from '../../core/api/alexa.api';
import { errorMessage } from '../../core/api/api-error';
import { ShoppingApi } from '../../core/api/shopping.api';
import { ToastService } from '../../core/ui/toast.service';

const SYNC_LABELS: Record<string, string> = {
  pending: 'wird gesendet',
  synced: 'bei Alexa',
  failed: 'Fehler',
  skipped: 'nicht gesendet',
};

/** Vorratswart's shopping list. New items are also sent to Alexa when it is connected. */
@Component({
  selector: 'vw-shopping-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, RouterLink, DatePipe],
  templateUrl: './shopping.page.html',
  styleUrl: './shopping.page.scss',
})
export class ShoppingPage {
  private readonly api = inject(ShoppingApi);
  private readonly toasts = inject(ToastService);

  protected readonly items = rxResource({ stream: () => this.api.list() });
  private readonly alexaApi = inject(AlexaApi);
  protected readonly alexa = rxResource({ stream: () => this.alexaApi.status() });
  protected readonly syncLabels = SYNC_LABELS;
  protected readonly newName = signal('');
  protected readonly showDone = signal(false);

  protected readonly open = computed(() => this.all().filter((i) => i.status === 'open'));
  protected readonly done = computed(() => this.all().filter((i) => i.status === 'done'));


  private all(): ShoppingItem[] {
    return this.items.hasValue() ? this.items.value() : [];
  }

  protected async add(): Promise<void> {
    const name = this.newName().trim();
    if (!name) return;
    await this.run(() => this.api.add({ name }), () => this.newName.set(''));
  }

  protected toggle(item: ShoppingItem): Promise<void> {
    return this.run(() => this.api.update(item.id, { status: item.status === 'open' ? 'done' : 'open' }));
  }

  protected resync(item: ShoppingItem): Promise<void> {
    return this.run(() => this.api.resync(item.id), () => this.toasts.success('Wird erneut gesendet'));
  }

  protected remove(item: ShoppingItem): Promise<void> {
    return this.run(() => this.api.remove(item.id));
  }

  protected reload(): void {
    this.items.reload();
    this.alexa.reload();
  }

  private async run(action: () => Observable<unknown>, after?: () => void) {
    try {
      await firstValueFrom(action(), { defaultValue: undefined });
      after?.();
      this.items.reload();
    } catch (error) {
      this.toasts.error(errorMessage(error));
    }
  }
}

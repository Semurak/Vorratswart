import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import type { Location } from '@vorratswart/shared';
import { errorMessage } from '../../core/api/api-error';
import { LocationsApi } from '../../core/api/locations.api';
import { ToastService } from '../../core/ui/toast.service';

/** Storage locations such as fridge, freezer and pantry. */
@Component({
  selector: 'vw-locations-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule],
  template: `
    <div class="page">
      <header class="page-head"><h1>Lagerorte</h1></header>

      <div class="stack">
        @for (location of locations.value() ?? []; track location.id) {
          <div class="card row-between">
            <span>
              <b>{{ location.name }}</b>
              @if (location.isFrozen) { <span class="pill neutral">gefroren</span> }
            </span>
            <button type="button" class="btn ghost small" (click)="toggleFrozen(location)">
              {{ location.isFrozen ? 'Nicht gefroren' : 'Gefroren' }}
            </button>
          </div>
        }
      </div>

      <form class="card stack" [formGroup]="form" (ngSubmit)="create()">
        <div class="field">
          <label for="l-name">Neuer Lagerort</label>
          <input id="l-name" class="input" formControlName="name" placeholder="z. B. Keller" />
        </div>
        <label class="row small">
          <input type="checkbox" formControlName="isFrozen" /> Gefrierort
        </label>
        <button type="submit" class="btn" [disabled]="form.invalid || saving()">Hinzufügen</button>
      </form>
    </div>
  `,
  styles: `
    .row-between {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
    }
  `,
})
export class LocationsPage {
  private readonly api = inject(LocationsApi);
  private readonly toasts = inject(ToastService);

  protected readonly locations = rxResource({ stream: () => this.api.list() });
  protected readonly saving = signal(false);
  protected readonly form = inject(FormBuilder).nonNullable.group({
    name: ['', [Validators.required, Validators.maxLength(120)]],
    isFrozen: [false],
  });

  protected async create(): Promise<void> {
    if (this.form.invalid) return;
    this.saving.set(true);
    try {
      await firstValueFrom(this.api.create(this.form.getRawValue()));
      this.form.reset();
      this.locations.reload();
    } catch (error) {
      this.toasts.error(errorMessage(error));
    } finally {
      this.saving.set(false);
    }
  }

  protected async toggleFrozen(location: Location): Promise<void> {
    try {
      await firstValueFrom(this.api.update(location.id, { isFrozen: !location.isFrozen }));
      this.locations.reload();
    } catch (error) {
      this.toasts.error(errorMessage(error));
    }
  }
}

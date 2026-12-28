import { ChangeDetectionStrategy, Component, inject, input, output, signal, type OnInit } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import type { Container } from '@vorratswart/shared';
import { errorMessage } from '../../core/api/api-error';
import { ContainersApi } from '../../core/api/containers.api';
import { LocationsApi } from '../../core/api/locations.api';
import { ToastService } from '../../core/ui/toast.service';
import { BottomSheetComponent } from '../../shared/bottom-sheet.component';
import { DeleteButtonComponent } from '../../shared/delete-button.component';

/** Renames a container, changes its details or deletes it. */
@Component({
  selector: 'vw-edit-sheet',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, BottomSheetComponent, DeleteButtonComponent],
  template: `
    <vw-bottom-sheet title="Behälter bearbeiten" (closed)="closed.emit()">
      <form class="stack" [formGroup]="form" (ngSubmit)="save()">
        <div class="field">
          <label for="c-name">Name</label>
          <input id="c-name" class="input" formControlName="name" />
        </div>
        <div class="grid-2">
          <div class="field">
            <label for="c-size">Größe</label>
            <input id="c-size" class="input" formControlName="size" placeholder="S, M, L …" />
          </div>
          <div class="field">
            <label for="c-location">Standard-Lagerort</label>
            <select id="c-location" class="input" formControlName="defaultLocationId">
              <option [ngValue]="null">keiner</option>
              @for (location of locations.value() ?? []; track location.id) {
                <option [ngValue]="location.id">{{ location.name }}</option>
              }
            </select>
          </div>
        </div>
        <div class="field">
          <label for="c-note">Notiz</label>
          <textarea id="c-note" class="input" rows="2" formControlName="note"></textarea>
        </div>
        <button type="submit" class="btn block" [disabled]="form.invalid || saving()">Speichern</button>
      </form>

      @if (container().activeEntry) {
        <p class="small muted">Zum Löschen muss der Behälter leer sein. Buche den Inhalt zuerst aus.</p>
      } @else {
        <vw-delete-button
          label="Behälter löschen"
          question="Behälter wirklich löschen? Seine Codes werden frei, bisherige Buchungen bleiben in der Statistik."
          [disabled]="saving()"
          (confirmed)="remove()"
        />
      }
    </vw-bottom-sheet>
  `,
})
export class EditSheetComponent implements OnInit {
  private readonly api = inject(ContainersApi);
  private readonly locationsApi = inject(LocationsApi);
  private readonly toasts = inject(ToastService);

  readonly container = input.required<Container>();
  readonly saved = output<void>();
  readonly deleted = output<void>();
  readonly closed = output<void>();

  protected readonly locations = rxResource({ stream: () => this.locationsApi.list() });
  protected readonly saving = signal(false);
  protected readonly form = inject(FormBuilder).nonNullable.group({
    name: ['', [Validators.required, Validators.maxLength(120)]],
    size: ['', [Validators.maxLength(32)]],
    defaultLocationId: [null as number | null],
    note: ['', [Validators.maxLength(1000)]],
  });

  ngOnInit(): void {
    const { name, size, defaultLocationId, note } = this.container();
    this.form.setValue({ name, size: size ?? '', defaultLocationId, note: note ?? '' });
  }

  protected async save(): Promise<void> {
    if (this.form.invalid || this.saving()) return;
    const value = this.form.getRawValue();
    await this.run(async () => {
      await firstValueFrom(
        this.api.update(this.container().id, {
          name: value.name,
          size: value.size.trim() || null,
          defaultLocationId: value.defaultLocationId,
          note: value.note.trim() || null,
        }),
      );
      this.saved.emit();
    });
  }

  protected async remove(): Promise<void> {
    await this.run(async () => {
      await firstValueFrom(this.api.delete(this.container().id));
      this.deleted.emit();
    });
  }

  private async run(action: () => Promise<void>): Promise<void> {
    this.saving.set(true);
    try {
      await action();
    } catch (error) {
      this.toasts.error(errorMessage(error));
    } finally {
      this.saving.set(false);
    }
  }
}

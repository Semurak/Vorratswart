import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { errorMessage } from '../../core/api/api-error';
import { ContainersApi } from '../../core/api/containers.api';
import { ExpiryBadgeComponent } from '../../shared/expiry-badge.component';

type Filter = 'all' | 'occupied' | 'empty';

/** All containers with their current content. */
@Component({
  selector: 'vw-containers-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, ExpiryBadgeComponent],
  template: `
    <div class="page">
      <header class="page-head">
        <h1>Behälter</h1>
        <a class="btn small ghost" routerLink="/containers/new">Neu</a>
      </header>

      <div class="chips" role="group" aria-label="Filter">
        @for (option of filters; track option.key) {
          <button type="button" class="chip" [attr.aria-pressed]="filter() === option.key" (click)="filter.set(option.key)">
            {{ option.label }}
          </button>
        }
      </div>

      @if (containers.error(); as error) {
        <div class="card empty"><p>{{ message(error) }}</p></div>
      } @else if (visible().length === 0 && containers.hasValue()) {
        <div class="card empty">
          <p>Keine Behälter gefunden.</p>
          <p class="small">Scanne einen Zwilling-Code oder lege einen Behälter an.</p>
        </div>
      }

      <div class="stack">
        @for (container of visible(); track container.id) {
          <a class="card row-link" [routerLink]="['/containers', container.id]">
            <span class="stack-tight">
              <b>{{ container.name }}</b>
              <span class="small muted">
                @if (container.activeEntry; as entry) { {{ entry.product.name }} } @else { leer }
                · <span class="mono">{{ container.ownCode }}</span>
              </span>
            </span>
            @if (container.activeEntry; as entry) {
              <vw-expiry-badge [expiry]="entry.expiry" />
            } @else {
              <span class="pill neutral">leer</span>
            }
          </a>
        }
      </div>
    </div>
  `,
  styles: `
    .row-link {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      color: inherit;
      text-decoration: none;
    }
    .stack-tight {
      display: flex;
      flex-direction: column;
      min-width: 0;
    }
  `,
})
export class ContainersPage {
  private readonly api = inject(ContainersApi);

  protected readonly filters: { key: Filter; label: string }[] = [
    { key: 'all', label: 'Alle' },
    { key: 'occupied', label: 'Befüllt' },
    { key: 'empty', label: 'Leer' },
  ];
  protected readonly filter = signal<Filter>('all');
  protected readonly containers = rxResource({ stream: () => this.api.list() });

  protected readonly visible = computed(() => {
    const list = this.containers.hasValue() ? this.containers.value() : [];
    switch (this.filter()) {
      case 'occupied':
        return list.filter((c) => c.activeEntry);
      case 'empty':
        return list.filter((c) => !c.activeEntry);
      default:
        return list;
    }
  });

  protected message(error: unknown): string {
    return errorMessage(error);
  }
}

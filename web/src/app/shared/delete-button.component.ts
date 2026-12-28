import {
  ChangeDetectionStrategy,
  Component,
  booleanAttribute,
  input,
  output,
  signal,
} from '@angular/core';

/** Delete action that asks for confirmation in place before it emits. */
@Component({
  selector: 'vw-delete-button',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (asking()) {
      <p class="small" role="alert">{{ question() }}</p>
      <div class="grid-2">
        <button type="button" class="btn ghost" (click)="asking.set(false)">Abbrechen</button>
        <button type="button" class="btn danger" [disabled]="disabled()" (click)="confirmed.emit()">Löschen</button>
      </div>
    } @else {
      <button type="button" class="btn ghost block ask" [disabled]="disabled()" (click)="asking.set(true)">
        {{ label() }}
      </button>
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .ask {
      color: var(--crit);
    }
  `,
})
export class DeleteButtonComponent {
  readonly label = input.required<string>();
  readonly question = input.required<string>();
  readonly disabled = input(false, { transform: booleanAttribute });
  readonly confirmed = output<void>();

  protected readonly asking = signal(false);
}

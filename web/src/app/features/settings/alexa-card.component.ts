import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
  type OnInit,
} from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type { AlexaStatus } from '@vorratswart/shared';
import { AlexaApi } from '../../core/api/alexa.api';
import { errorMessage } from '../../core/api/api-error';
import { ToastService } from '../../core/ui/toast.service';

const POLL_MS = 3000;

/** Connects the Alexa shopping list through the Amazon login proxy. */
@Component({
  selector: 'vw-alexa-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe],
  template: `
    <section class="card stack">
      <div class="head">
        <h2>Alexa-Einkaufsliste</h2>
        <span class="pill" [class.neutral]="!connected()">{{ stateLabel() }}</span>
      </div>

      @switch (status()?.state) {
        @case ('connected') {
          <p class="small muted">
            Neue Artikel der Einkaufsliste werden an Alexa gesendet.
            @if (status()?.connectedAt; as at) { Verbunden seit {{ at | date: 'dd.MM.yyyy' }}. }
          </p>
          <div class="grid-2">
            <button type="button" class="btn ghost" [disabled]="busy()" (click)="test()">Test senden</button>
            <button type="button" class="btn ghost" [disabled]="busy()" (click)="disconnect()">Trennen</button>
          </div>
        }
        @case ('awaiting_login') {
          <ol class="steps small">
            <li>Öffne die Anmeldeseite. Sie läuft direkt auf deinem Server, nicht über HTTPS.</li>
            <li>Melde dich bei Amazon an und bestätige mit deiner Authenticator-App.</li>
            <li>Danach diese Seite offen lassen, sie aktualisiert sich selbst.</li>
          </ol>
          @if (status()?.loginUrl; as url) {
            <a class="btn" [href]="url" target="_blank" rel="noopener">Bei Amazon anmelden</a>
            <span class="small muted mono">{{ url }}</span>
          }
          <button type="button" class="btn ghost small" (click)="disconnect()">Abbrechen</button>
        }
        @case ('connecting') {
          <p class="small muted">Verbindung wird hergestellt …</p>
        }
        @case ('unavailable') {
          <p class="small muted">
            Die Anmeldung ist auf dem Server nicht eingerichtet. Setze in Portainer
            <span class="mono">ALEXA_PROXY_HOST</span> auf die IP deines Docker-Hosts und deploye neu.
          </p>
        }
        @default {
          @if (status()?.error; as error) {
            <p class="small error-text">Letzter Fehler: {{ error }}</p>
          }
          <p class="small muted">
            Verbinde dein Amazon-Konto, damit ausgebuchte Artikel auf der Alexa-Einkaufsliste landen.
            Vorratswart sieht dein Passwort nicht, es speichert nur die Anmeldesitzung verschlüsselt.
          </p>
          <button type="button" class="btn" [disabled]="busy()" (click)="connect()">Mit Alexa verbinden</button>
        }
      }
    </section>
  `,
  styles: `
    .head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
    }
    .steps {
      margin: 0;
      padding-left: 1.2em;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .error-text {
      color: var(--crit);
    }
  `,
})
export class AlexaCardComponent implements OnInit {
  private readonly api = inject(AlexaApi);
  private readonly toasts = inject(ToastService);
  private timer: ReturnType<typeof setTimeout> | undefined;

  protected readonly status = signal<AlexaStatus | null>(null);
  protected readonly busy = signal(false);
  protected readonly connected = computed(() => this.status()?.state === 'connected');
  protected readonly stateLabel = computed(() => {
    switch (this.status()?.state) {
      case 'connected':
        return 'verbunden';
      case 'awaiting_login':
        return 'Anmeldung offen';
      case 'connecting':
        return 'verbindet';
      case 'error':
        return 'Fehler';
      case 'unavailable':
        return 'nicht eingerichtet';
      case 'disconnected':
        return 'nicht verbunden';
      default:
        return '…';
    }
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
  }

  ngOnInit(): void {
    void this.refresh();
  }

  protected async connect(): Promise<void> {
    await this.act(() => this.api.connect());
  }

  protected async disconnect(): Promise<void> {
    await this.act(() => this.api.disconnect());
  }

  protected async test(): Promise<void> {
    this.busy.set(true);
    try {
      await firstValueFrom(this.api.test('Vorratswart Test'), { defaultValue: undefined });
      this.toasts.success('„Vorratswart Test“ steht jetzt auf deiner Alexa-Liste');
    } catch (error) {
      this.toasts.error(errorMessage(error));
    } finally {
      this.busy.set(false);
    }
  }

  private async act(request: () => ReturnType<AlexaApi['connect']>): Promise<void> {
    this.busy.set(true);
    try {
      this.apply(await firstValueFrom(request()));
    } catch (error) {
      this.toasts.error(errorMessage(error));
    } finally {
      this.busy.set(false);
    }
  }

  private async refresh(): Promise<void> {
    try {
      this.apply(await firstValueFrom(this.api.status()));
    } catch {
      this.schedule();
    }
  }

  /** Polls while a login or connection is in progress. */
  private apply(status: AlexaStatus): void {
    const wasPending = this.status()?.state === 'awaiting_login' || this.status()?.state === 'connecting';
    this.status.set(status);
    if (status.state === 'awaiting_login' || status.state === 'connecting') {
      this.schedule();
    } else if (wasPending && status.state === 'connected') {
      this.toasts.success('Alexa ist verbunden');
    }
  }

  private schedule(): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.refresh(), POLL_MS);
  }
}

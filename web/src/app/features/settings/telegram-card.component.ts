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
import { FormsModule } from '@angular/forms';
import { firstValueFrom, type Observable } from 'rxjs';
import type { TelegramPreferencesUpdate, TelegramStatus } from '@vorratswart/shared';
import { errorMessage } from '../../core/api/api-error';
import { TelegramApi } from '../../core/api/telegram.api';
import { ToastService } from '../../core/ui/toast.service';

const POLL_MS = 3000;
const HOURS = Array.from({ length: 24 }, (_, hour) => hour);

/** Links a Telegram bot for the daily best-before message and alerts. */
@Component({
  selector: 'vw-telegram-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, DatePipe],
  template: `
    <section class="card stack">
      <div class="head">
        <h2>Telegram</h2>
        <span class="pill" [class.neutral]="status()?.state !== 'connected'">{{ stateLabel() }}</span>
      </div>

      @switch (status()?.state) {
        @case ('connected') {
          @let s = status()!;
          <p class="small muted">
            Nachrichten gehen an {{ s.chatIsGroup ? 'die Gruppe' : '' }} <b>{{ s.chatName }}</b> über
            <span class="mono">&#64;{{ s.botName }}</span>.
            @if (!s.chatIsGroup) {
              Für den ganzen Haushalt: Trennen und mit einer Gruppe neu verbinden.
            }
          </p>

          <label class="toggle">
            <span>
              <b>Tägliche MHD-Nachricht</b>
              <span class="small muted">Nur wenn etwas abgelaufen ist oder bald abläuft</span>
            </span>
            <input
              type="checkbox"
              role="switch"
              [ngModel]="s.preferences.digestEnabled"
              (ngModelChange)="update({ digestEnabled: $event })"
            />
          </label>

          @if (s.preferences.digestEnabled) {
            <div class="field">
              <label for="digest-hour">Uhrzeit</label>
              <select
                id="digest-hour"
                class="input"
                [ngModel]="s.preferences.digestHour"
                (ngModelChange)="update({ digestHour: +$event })"
              >
                @for (hour of hours; track hour) {
                  <option [ngValue]="hour">{{ hour }}:00 Uhr</option>
                }
              </select>
              @if (s.lastDigestDate) {
                <span class="hint">Zuletzt geprüft am {{ s.lastDigestDate | date: 'dd.MM.yyyy' }}</span>
              }
            </div>
          }

          <label class="toggle">
            <span>
              <b>Warnungen</b>
              <span class="small muted">Wenn die Alexa-Verbindung abbricht</span>
            </span>
            <input
              type="checkbox"
              role="switch"
              [ngModel]="s.preferences.alertsEnabled"
              (ngModelChange)="update({ alertsEnabled: $event })"
            />
          </label>

          @if (s.error) {
            <p class="small error-text">Letzter Fehler: {{ s.error }}</p>
          }

          <div class="grid-2">
            <button type="button" class="btn ghost" [disabled]="busy()" (click)="test()">Jetzt senden</button>
            <button type="button" class="btn ghost" [disabled]="busy()" (click)="disconnect()">Trennen</button>
          </div>
        }

        @case ('awaiting_chat') {
          @let s = status()!;
          <p class="small muted">Wohin sollen die Nachrichten gehen?</p>

          <div class="option stack">
            <b>Nur an mich</b>
            <span class="small muted">Öffnet den Bot. Dort auf <b>Starten</b> tippen.</span>
            @if (s.linkUrl; as url) {
              <a class="btn" [href]="url" target="_blank" rel="noopener">In Telegram öffnen</a>
            }
          </div>

          <div class="option stack">
            <b>An eine Gruppe</b>
            <span class="small muted">
              Für den ganzen Haushalt: Gruppe auswählen, Bot hinzufügen, fertig. Alle in der Gruppe
              bekommen dieselben Nachrichten. Leg die Gruppe vorher in Telegram an.
            </span>
            @if (s.groupLinkUrl; as url) {
              <a class="btn ghost" [href]="url" target="_blank" rel="noopener">Zu einer Gruppe hinzufügen</a>
            }
          </div>

          <span class="small muted">
            Danach hierher zurückkommen, die Seite verbindet sich selbst. Klappt der Link nicht? Schick
            dem Bot <span class="mono">&#64;{{ s.botName }}</span> (in der Gruppe oder privat):
            <span class="mono">/start {{ s.linkCode }}</span>
          </span>
          <button type="button" class="btn ghost small" (click)="disconnect()">Abbrechen</button>
        }

        @default {
          <p class="small muted">
            Bekomme jeden Morgen eine Nachricht, wenn etwas abläuft. Dafür brauchst du einen eigenen
            Telegram-Bot:
          </p>
          <ol class="steps small">
            <li>In Telegram <span class="mono">&#64;BotFather</span> öffnen und <span class="mono">/newbot</span> senden.</li>
            <li>Einen Namen und einen Benutzernamen für den Bot vergeben.</li>
            <li>Den Token, den BotFather schickt, hier einfügen.</li>
          </ol>
          <form class="stack" (ngSubmit)="connect()">
            <div class="field">
              <label for="telegram-token">Bot-Token</label>
              <input
                id="telegram-token"
                name="token"
                class="input mono"
                autocomplete="off"
                autocapitalize="off"
                spellcheck="false"
                placeholder="123456789:AA…"
                [ngModel]="token()"
                (ngModelChange)="token.set($event)"
              />
              <span class="hint">Wird verschlüsselt gespeichert.</span>
            </div>
            <button type="submit" class="btn" [disabled]="busy() || !token().trim()">Verbinden</button>
          </form>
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
    .option {
      gap: 6px;
      padding: 12px;
      border: 1px solid var(--line);
      border-radius: var(--radius-sm);
    }
  `,
})
export class TelegramCardComponent implements OnInit {
  private readonly api = inject(TelegramApi);
  private readonly toasts = inject(ToastService);
  private timer: ReturnType<typeof setTimeout> | undefined;

  protected readonly hours = HOURS;
  protected readonly status = signal<TelegramStatus | null>(null);
  protected readonly token = signal('');
  protected readonly busy = signal(false);
  protected readonly stateLabel = computed(() => {
    switch (this.status()?.state) {
      case 'connected':
        return 'verbunden';
      case 'awaiting_chat':
        return 'warte auf Start';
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
    void this.load(this.api.status());
  }

  protected async connect(): Promise<void> {
    if (await this.act(this.api.connect(this.token().trim()))) this.token.set('');
  }

  protected async disconnect(): Promise<void> {
    await this.act(this.api.disconnect());
  }

  protected async update(update: TelegramPreferencesUpdate): Promise<void> {
    await this.act(this.api.updatePreferences(update));
  }

  protected async test(): Promise<void> {
    this.busy.set(true);
    try {
      await firstValueFrom(this.api.test(), { defaultValue: undefined });
      this.toasts.success('Nachricht an Telegram gesendet');
    } catch (error) {
      this.toasts.error(errorMessage(error));
    } finally {
      this.busy.set(false);
    }
  }

  /** Runs a request that returns the new status. Returns false on failure. */
  private async act(request: Observable<TelegramStatus>): Promise<boolean> {
    this.busy.set(true);
    try {
      this.apply(await firstValueFrom(request));
      return true;
    } catch (error) {
      this.toasts.error(errorMessage(error));
      return false;
    } finally {
      this.busy.set(false);
    }
  }

  private async load(request: Observable<TelegramStatus>): Promise<void> {
    try {
      this.apply(await firstValueFrom(request));
    } catch {
      // Retried by the next poll while linking; otherwise the card stays in its last state.
      if (this.status()?.state === 'awaiting_chat') this.schedule();
    }
  }

  /** Polls the bot for the /start message while linking. */
  private apply(status: TelegramStatus): void {
    const wasLinking = this.status()?.state === 'awaiting_chat';
    this.status.set(status);
    if (status.state === 'awaiting_chat') {
      this.schedule();
    } else if (wasLinking && status.state === 'connected') {
      this.toasts.success('Telegram ist verbunden');
    }
  }

  private schedule(): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.load(this.api.link()), POLL_MS);
  }
}

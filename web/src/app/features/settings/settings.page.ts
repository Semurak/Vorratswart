import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AlexaCardComponent } from './alexa-card.component';
import { TelegramCardComponent } from './telegram-card.component';

/** "Mehr": statistics, master data and integrations. */
@Component({
  selector: 'vw-settings-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, AlexaCardComponent, TelegramCardComponent],
  template: `
    <div class="page">
      <header class="page-head"><h1>Mehr</h1></header>

      <a class="card pick" routerLink="/stats">
        <span><b>Statistik</b><br /><span class="small muted">Verbrauch, Wegwerfquote, Reichweite</span></span>
        <span aria-hidden="true">›</span>
      </a>

      <nav class="stack" aria-label="Stammdaten">
        <a class="card pick" routerLink="/products">
          <span><b>Produkte</b><br /><span class="small muted">Haltbarkeit, Einheiten, Namen für die Einkaufsliste</span></span>
          <span aria-hidden="true">›</span>
        </a>
        <a class="card pick" routerLink="/locations">
          <span><b>Lagerorte</b><br /><span class="small muted">Kühlschrank, Gefrierschrank, Vorrat …</span></span>
          <span aria-hidden="true">›</span>
        </a>
      </nav>

      <h2 class="eyebrow">Verbindungen</h2>
      <vw-alexa-card />
      <vw-telegram-card />
    </div>
  `,
  styles: `
    a.card.pick {
      text-decoration: none;
      color: inherit;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
    }
  `,
})
export class SettingsPage {}

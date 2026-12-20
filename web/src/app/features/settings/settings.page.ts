import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AlexaCardComponent } from './alexa-card.component';

/** "Mehr": master data and integrations. */
@Component({
  selector: 'vw-settings-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, AlexaCardComponent],
  template: `
    <div class="page">
      <header class="page-head"><h1>Mehr</h1></header>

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

      <vw-alexa-card />
    </div>
  `,
  styles: `
    a.card.pick {
      text-decoration: none;
    }
  `,
})
export class SettingsPage {}

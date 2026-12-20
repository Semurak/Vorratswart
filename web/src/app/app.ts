import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AppUpdateService } from './core/sw/app-update.service';
import { ToastHostComponent } from './core/ui/toast-host.component';

interface NavItem {
  path: string;
  label: string;
  icon: string;
  exact: boolean;
}

/** App shell: page outlet, bottom navigation and the scan button. */
@Component({
  selector: 'vw-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, ToastHostComponent],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  protected readonly nav: NavItem[] = [
    { path: '/', label: 'Vorrat', icon: 'M4 6h16M4 12h16M4 18h10', exact: true },
    { path: '/shopping', label: 'Einkauf', icon: 'M3 4h2l2.4 11h10.2L20 7H6.2M9 20a1 1 0 100-2 1 1 0 000 2zm8 0a1 1 0 100-2 1 1 0 000 2z', exact: false },
    { path: '/containers', label: 'Behälter', icon: 'M6 7h12l-1 13H7L6 7zM5 4h14v3H5z', exact: false },
    { path: '/settings', label: 'Mehr', icon: 'M5 12h.01M12 12h.01M19 12h.01', exact: false },
  ];

  constructor() {
    inject(AppUpdateService).watch();
  }
}

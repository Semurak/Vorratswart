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
    { path: '/containers', label: 'Behälter', icon: 'M6 7h12l-1 13H7L6 7zM5 4h14v3H5z', exact: false },
    { path: '/products', label: 'Produkte', icon: 'M4 7l8-4 8 4-8 4-8-4zm0 5l8 4 8-4M4 17l8 4 8-4', exact: false },
    { path: '/locations', label: 'Orte', icon: 'M12 21s-7-6.2-7-11a7 7 0 0114 0c0 4.8-7 11-7 11zm0-8.5a2.5 2.5 0 100-5 2.5 2.5 0 000 5z', exact: false },
  ];

  constructor() {
    inject(AppUpdateService).watch();
  }
}

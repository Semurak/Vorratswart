import { Routes } from '@angular/router';

/** Feature pages are lazy-loaded; each feature owns its folder under features/. */
export const routes: Routes = [
  {
    path: '',
    title: 'Vorrat',
    loadComponent: () => import('./features/overview/overview.page').then((m) => m.OverviewPage),
  },
  {
    path: 'scan',
    title: 'Scannen',
    loadComponent: () => import('./features/scan/scan.page').then((m) => m.ScanPage),
  },
  {
    // Target URL of NFC tags and own QR labels
    path: 'c/:code',
    loadComponent: () =>
      import('./features/containers/own-code-redirect.page').then((m) => m.OwnCodeRedirectPage),
  },
  {
    path: 'containers',
    title: 'Behälter',
    loadComponent: () =>
      import('./features/containers/containers.page').then((m) => m.ContainersPage),
  },
  {
    path: 'containers/new',
    title: 'Neuer Behälter',
    loadComponent: () =>
      import('./features/containers/container-new.page').then((m) => m.ContainerNewPage),
  },
  {
    path: 'containers/:id',
    title: 'Behälter',
    loadComponent: () =>
      import('./features/containers/container-detail.page').then((m) => m.ContainerDetailPage),
  },
  {
    path: 'containers/:id/store',
    title: 'Einlagern',
    loadComponent: () => import('./features/stock/store.page').then((m) => m.StorePage),
  },
  {
    path: 'shopping',
    title: 'Einkauf',
    loadComponent: () => import('./features/shopping/shopping.page').then((m) => m.ShoppingPage),
  },
  {
    path: 'settings',
    title: 'Mehr',
    loadComponent: () => import('./features/settings/settings.page').then((m) => m.SettingsPage),
  },
  {
    path: 'stats',
    title: 'Statistik',
    loadComponent: () => import('./features/stats/stats.page').then((m) => m.StatsPage),
  },
  {
    path: 'products',
    title: 'Produkte',
    loadComponent: () => import('./features/products/products.page').then((m) => m.ProductsPage),
  },
  {
    path: 'locations',
    title: 'Lagerorte',
    loadComponent: () =>
      import('./features/locations/locations.page').then((m) => m.LocationsPage),
  },
  { path: '**', redirectTo: '' },
];

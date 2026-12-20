import type { AppConfig } from './core/config.js';
import type { Clock } from './core/clock.js';
import type { Db } from './core/db/database.js';
import { ContainersService } from './modules/containers/containers.service.js';
import { LocationsService } from './modules/locations/locations.service.js';
import { ProductsService } from './modules/products/products.service.js';
import { StockService } from './modules/stock/stock.service.js';

/**
 * Composition root: the single place where services are created and wired.
 * A new module adds its service here and its routes in app.ts.
 */
export interface AppServices {
  locations: LocationsService;
  products: ProductsService;
  stock: StockService;
  containers: ContainersService;
}

export function createServices(
  db: Db,
  clock: Clock,
  config: Pick<AppConfig, 'dueSoonDays' | 'publicBaseUrl'>,
): AppServices {
  const locations = new LocationsService(db);
  const products = new ProductsService(db);
  const stock = new StockService(db, clock, products, { dueSoonDays: config.dueSoonDays });
  const containers = new ContainersService(db, stock, { publicBaseUrl: config.publicBaseUrl });
  return { locations, products, stock, containers };
}

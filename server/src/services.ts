import type { AppConfig } from './core/config.js';
import type { Clock } from './core/clock.js';
import type { Db } from './core/db/database.js';
import { silentLogger, type Logger } from './core/logger.js';
import { SecretBox } from './core/secret-box.js';
import { AlexaRemoteGateway } from './integrations/alexa/alexa-remote.gateway.js';
import type { AlexaGateway } from './integrations/alexa/alexa.gateway.js';
import { AlexaService } from './integrations/alexa/alexa.service.js';
import { ContainersService } from './modules/containers/containers.service.js';
import { LocationsService } from './modules/locations/locations.service.js';
import { ProductsService } from './modules/products/products.service.js';
import { SettingsService } from './modules/settings/settings.service.js';
import { ShoppingService } from './modules/shopping/shopping.service.js';
import { StockService } from './modules/stock/stock.service.js';

/**
 * Composition root: the single place where services are created and wired.
 * A new module adds its service here and its routes in app.ts.
 */
export interface AppServices {
  locations: LocationsService;
  products: ProductsService;
  shopping: ShoppingService;
  stock: StockService;
  containers: ContainersService;
  settings: SettingsService;
  alexa: AlexaService;
}

export type ServicesConfig = Pick<
  AppConfig,
  'dueSoonDays' | 'publicBaseUrl' | 'appSecret' | 'alexa'
>;

export interface ServicesDeps {
  logger?: Logger;
  /** Replaces the Amazon connection, e.g. with a fake in tests. */
  alexaGateway?: AlexaGateway;
}

export function createServices(
  db: Db,
  clock: Clock,
  config: ServicesConfig,
  deps: ServicesDeps = {},
): AppServices {
  const logger = deps.logger ?? silentLogger;
  const settings = new SettingsService(db, new SecretBox(config.appSecret));
  const locations = new LocationsService(db);
  const products = new ProductsService(db);
  const shopping = new ShoppingService(db, clock);
  const stock = new StockService(db, clock, products, shopping, {
    dueSoonDays: config.dueSoonDays,
  });
  const containers = new ContainersService(db, stock, { publicBaseUrl: config.publicBaseUrl });

  const alexaGateway =
    deps.alexaGateway ??
    new AlexaRemoteGateway({
      proxyHost: config.alexa.proxyHost,
      proxyPort: config.alexa.proxyPort,
      amazonPage: config.alexa.amazonPage,
      logger,
    });
  const alexa = new AlexaService(alexaGateway, settings, shopping, clock, logger, {
    loginAvailable: Boolean(config.alexa.proxyHost),
    amazonPage: config.alexa.amazonPage,
  });

  return { locations, products, shopping, stock, containers, settings, alexa };
}

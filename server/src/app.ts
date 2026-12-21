import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import Fastify, { type FastifyInstance, type FastifyServerOptions } from 'fastify';
import fastifyStatic from '@fastify/static';
import fastifySwagger from '@fastify/swagger';
import fastifySwaggerUi from '@fastify/swagger-ui';
import {
  jsonSchemaTransform,
  serializerCompiler,
  validatorCompiler,
  type ZodTypeProvider,
} from 'fastify-type-provider-zod';
import { ERROR_CODES, type ApiError } from '@vorratswart/shared/contracts';
import type { Db } from './core/db/database.js';
import { registerErrorHandler } from './core/http/error-handler.js';
import { alexaRoutes } from './integrations/alexa/alexa.routes.js';
import { telegramRoutes } from './integrations/telegram/telegram.routes.js';
import { containersRoutes } from './modules/containers/containers.routes.js';
import { healthRoutes } from './modules/health/health.routes.js';
import { locationsRoutes } from './modules/locations/locations.routes.js';
import { productsRoutes } from './modules/products/products.routes.js';
import { shoppingRoutes } from './modules/shopping/shopping.routes.js';
import { statsRoutes } from './modules/stats/stats.routes.js';
import { stockRoutes } from './modules/stock/stock.routes.js';
import type { AppServices } from './services.js';

export const API_PREFIX = '/api/v1';

export interface BuildAppOptions {
  db: Db;
  services: AppServices;
  version: string;
  webRoot?: string | undefined;
  logger?: FastifyServerOptions['loggerInstance'];
}

export async function buildApp(options: BuildAppOptions): Promise<FastifyInstance> {
  const app = Fastify({
    ...(options.logger ? { loggerInstance: options.logger } : { logger: false }),
    // The app runs behind the reverse proxy; trust its forwarded headers.
    trustProxy: true,
  }).withTypeProvider<ZodTypeProvider>();

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  registerErrorHandler(app);

  await app.register(fastifySwagger, {
    openapi: {
      info: { title: 'Vorratswart API', version: options.version },
    },
    transform: jsonSchemaTransform,
  });
  await app.register(fastifySwaggerUi, { routePrefix: '/api/docs' });

  await app.register(healthRoutes, { prefix: '/api', db: options.db, version: options.version });

  await app.register(
    async (api) => {
      const { services } = options;
      await api.register(locationsRoutes, { services });
      await api.register(productsRoutes, { services });
      await api.register(containersRoutes, { services });
      await api.register(stockRoutes, { services });
      await api.register(shoppingRoutes, { services });
      await api.register(statsRoutes, { services });
      await api.register(alexaRoutes, { services });
      await api.register(telegramRoutes, { services });
    },
    { prefix: API_PREFIX },
  );

  registerFrontend(app, options.webRoot);
  return app;
}

/**
 * Serves the Angular app. Unknown non-API paths return index.html so client-side routes
 * such as /c/K7Q2MX (opened from an NFC tag) work on a fresh page load.
 */
function registerFrontend(app: FastifyInstance, webRoot: string | undefined): void {
  const root = webRoot ? resolve(webRoot) : undefined;
  const hasFrontend = root !== undefined && existsSync(resolve(root, 'index.html'));

  if (hasFrontend) {
    void app.register(fastifyStatic, { root, wildcard: false, index: ['index.html'] });
  }

  app.setNotFoundHandler((request, reply) => {
    const isApi = request.url.startsWith('/api/');
    if (!isApi && hasFrontend && request.method === 'GET') {
      // The service worker must always be revalidated, otherwise updates never arrive.
      return reply.header('Cache-Control', 'no-cache').sendFile('index.html');
    }
    const body: ApiError = {
      error: { code: ERROR_CODES.notFound, message: `Route ${request.method} ${request.url} not found` },
    };
    return reply.status(404).send(body);
  });
}

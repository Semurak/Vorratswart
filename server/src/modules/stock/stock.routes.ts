import { z } from 'zod';
import {
  CheckoutStockSchema,
  CorrectStockSchema,
  IdParamsSchema,
  MovementSchema,
  MoveStockSchema,
  StockEntrySchema,
  StockQuerySchema,
  StockSummarySchema,
  StoreStockSchema,
} from '@vorratswart/shared/contracts';
import type { ModulePlugin } from '../../core/http/types.js';

export const stockRoutes: ModulePlugin = async (app, { services }) => {
  const tags = ['stock'];
  const byId = { tags, params: IdParamsSchema, response: { 200: StockEntrySchema } };

  app.get(
    '/stock',
    { schema: { tags, querystring: StockQuerySchema, response: { 200: z.array(StockEntrySchema) } } },
    (request) => services.stock.list(request.query),
  );

  app.get('/stock/summary', { schema: { tags, response: { 200: StockSummarySchema } } }, () =>
    services.stock.summary(),
  );

  app.get('/stock/:id', { schema: byId }, (request) => services.stock.get(request.params.id));

  app.get(
    '/stock/:id/movements',
    { schema: { tags, params: IdParamsSchema, response: { 200: z.array(MovementSchema) } } },
    (request) => services.stock.movements(request.params.id),
  );

  app.post(
    '/stock',
    { schema: { tags, body: StoreStockSchema, response: { 201: StockEntrySchema } } },
    async (request, reply) => reply.status(201).send(await services.stock.store(request.body)),
  );

  app.post('/stock/:id/checkout', { schema: { ...byId, body: CheckoutStockSchema } }, (request) =>
    services.stock.checkout(request.params.id, request.body),
  );

  app.post('/stock/:id/move', { schema: { ...byId, body: MoveStockSchema } }, (request) =>
    services.stock.move(request.params.id, request.body),
  );

  app.patch('/stock/:id', { schema: { ...byId, body: CorrectStockSchema } }, (request) =>
    services.stock.correct(request.params.id, request.body),
  );

  app.post('/stock/:id/undo', { schema: byId }, (request) => services.stock.undo(request.params.id));
};

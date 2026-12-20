import { z } from 'zod';
import {
  AddShoppingItemSchema,
  IdParamsSchema,
  ShoppingItemSchema,
  ShoppingQuerySchema,
  UpdateShoppingItemSchema,
} from '@vorratswart/shared/contracts';
import type { ModulePlugin } from '../../core/http/types.js';

export const shoppingRoutes: ModulePlugin = async (app, { services }) => {
  const tags = ['shopping'];
  const item = { 200: ShoppingItemSchema };

  app.get(
    '/shopping',
    { schema: { tags, querystring: ShoppingQuerySchema, response: { 200: z.array(ShoppingItemSchema) } } },
    (request) => services.shopping.list(request.query),
  );

  app.post(
    '/shopping',
    { schema: { tags, body: AddShoppingItemSchema, response: { 201: ShoppingItemSchema } } },
    async (request, reply) => reply.status(201).send(await services.shopping.add(request.body)),
  );

  app.patch(
    '/shopping/:id',
    { schema: { tags, params: IdParamsSchema, body: UpdateShoppingItemSchema, response: item } },
    (request) => services.shopping.update(request.params.id, request.body),
  );

  app.post(
    '/shopping/:id/resync',
    { schema: { tags, params: IdParamsSchema, response: item } },
    (request) => services.shopping.resync(request.params.id),
  );

  app.delete(
    '/shopping/:id',
    { schema: { tags, params: IdParamsSchema, response: { 204: z.null() } } },
    async (request, reply) => {
      await services.shopping.remove(request.params.id);
      return reply.status(204).send(null);
    },
  );
};

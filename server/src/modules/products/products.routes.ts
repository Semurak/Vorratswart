import { z } from 'zod';
import {
  CreateProductSchema,
  DeleteResultSchema,
  IdParamsSchema,
  ProductQuerySchema,
  ProductSchema,
  UpdateProductSchema,
} from '@vorratswart/shared/contracts';
import type { ModulePlugin } from '../../core/http/types.js';

export const productsRoutes: ModulePlugin = async (app, { services }) => {
  const tags = ['products'];

  app.get(
    '/products',
    { schema: { tags, querystring: ProductQuerySchema, response: { 200: z.array(ProductSchema) } } },
    (request) => services.products.list(request.query),
  );

  app.get(
    '/products/:id',
    { schema: { tags, params: IdParamsSchema, response: { 200: ProductSchema } } },
    (request) => services.products.get(request.params.id),
  );

  app.post(
    '/products',
    { schema: { tags, body: CreateProductSchema, response: { 201: ProductSchema } } },
    async (request, reply) => reply.status(201).send(await services.products.create(request.body)),
  );

  app.patch(
    '/products/:id',
    {
      schema: {
        tags,
        params: IdParamsSchema,
        body: UpdateProductSchema,
        response: { 200: ProductSchema },
      },
    },
    (request) => services.products.update(request.params.id, request.body),
  );

  app.delete(
    '/products/:id',
    { schema: { tags, params: IdParamsSchema, response: { 200: DeleteResultSchema } } },
    (request) => services.products.delete(request.params.id),
  );
};

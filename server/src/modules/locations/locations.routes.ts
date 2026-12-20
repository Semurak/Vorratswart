import { z } from 'zod';
import {
  CreateLocationSchema,
  IdParamsSchema,
  LocationSchema,
  UpdateLocationSchema,
} from '@vorratswart/shared/contracts';
import type { ModulePlugin } from '../../core/http/types.js';

export const locationsRoutes: ModulePlugin = async (app, { services }) => {
  const tags = ['locations'];

  app.get(
    '/locations',
    { schema: { tags, response: { 200: z.array(LocationSchema) } } },
    () => services.locations.list(),
  );

  app.post(
    '/locations',
    { schema: { tags, body: CreateLocationSchema, response: { 201: LocationSchema } } },
    async (request, reply) => reply.status(201).send(await services.locations.create(request.body)),
  );

  app.patch(
    '/locations/:id',
    {
      schema: {
        tags,
        params: IdParamsSchema,
        body: UpdateLocationSchema,
        response: { 200: LocationSchema },
      },
    },
    (request) => services.locations.update(request.params.id, request.body),
  );
};

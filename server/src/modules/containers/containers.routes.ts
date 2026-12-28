import { z } from 'zod';
import {
  CodeInputSchema,
  ContainerQuerySchema,
  ContainerSchema,
  CreateContainerSchema,
  DeleteResultSchema,
  IdParamsSchema,
  IdSchema,
  ResolveCodeResultSchema,
  ResolveCodeSchema,
  UpdateContainerSchema,
} from '@vorratswart/shared/contracts';
import type { ModulePlugin } from '../../core/http/types.js';

export const containersRoutes: ModulePlugin = async (app, { services }) => {
  const tags = ['containers'];

  app.get(
    '/containers',
    {
      schema: { tags, querystring: ContainerQuerySchema, response: { 200: z.array(ContainerSchema) } },
    },
    (request) => services.containers.list(request.query),
  );

  app.get(
    '/containers/:id',
    { schema: { tags, params: IdParamsSchema, response: { 200: ContainerSchema } } },
    (request) => services.containers.get(request.params.id),
  );

  app.get(
    '/containers/by-own-code/:code',
    {
      schema: {
        tags,
        params: z.object({ code: z.string().min(1).max(16) }),
        response: { 200: ContainerSchema },
      },
    },
    (request) => services.containers.getByOwnCode(request.params.code),
  );

  app.post(
    '/containers/resolve',
    { schema: { tags, body: ResolveCodeSchema, response: { 200: ResolveCodeResultSchema } } },
    (request) => services.containers.resolve(request.body),
  );

  app.post(
    '/containers',
    { schema: { tags, body: CreateContainerSchema, response: { 201: ContainerSchema } } },
    async (request, reply) =>
      reply.status(201).send(await services.containers.create(request.body)),
  );

  app.patch(
    '/containers/:id',
    {
      schema: {
        tags,
        params: IdParamsSchema,
        body: UpdateContainerSchema,
        response: { 200: ContainerSchema },
      },
    },
    (request) => services.containers.update(request.params.id, request.body),
  );

  app.delete(
    '/containers/:id',
    { schema: { tags, params: IdParamsSchema, response: { 200: DeleteResultSchema } } },
    (request) => services.containers.delete(request.params.id),
  );

  app.post(
    '/containers/:id/codes',
    {
      schema: { tags, params: IdParamsSchema, body: CodeInputSchema, response: { 200: ContainerSchema } },
    },
    (request) => services.containers.addCode(request.params.id, request.body),
  );

  app.delete(
    '/containers/:id/codes/:codeId',
    {
      schema: {
        tags,
        params: z.object({ id: IdSchema, codeId: IdSchema }),
        response: { 200: ContainerSchema },
      },
    },
    (request) => services.containers.removeCode(request.params.id, request.params.codeId),
  );
};

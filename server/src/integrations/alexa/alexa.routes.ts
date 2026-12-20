import { z } from 'zod';
import { AlexaStatusSchema, AlexaTestSchema } from '@vorratswart/shared/contracts';
import type { ModulePlugin } from '../../core/http/types.js';

export const alexaRoutes: ModulePlugin = async (app, { services }) => {
  const tags = ['integrations'];
  const status = { 200: AlexaStatusSchema };

  app.get('/integrations/alexa', { schema: { tags, response: status } }, () =>
    services.alexa.status(),
  );

  app.post('/integrations/alexa/connect', { schema: { tags, response: status } }, () =>
    services.alexa.connect(),
  );

  app.post('/integrations/alexa/disconnect', { schema: { tags, response: status } }, () =>
    services.alexa.disconnect(),
  );

  app.post(
    '/integrations/alexa/test',
    { schema: { tags, body: AlexaTestSchema, response: { 204: z.null() } } },
    async (request, reply) => {
      await services.alexa.test(request.body.text);
      return reply.status(204).send(null);
    },
  );
};

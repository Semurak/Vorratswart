import { z } from 'zod';
import {
  TelegramConnectSchema,
  TelegramPreferencesUpdateSchema,
  TelegramStatusSchema,
} from '@vorratswart/shared/contracts';
import type { ModulePlugin } from '../../core/http/types.js';

export const telegramRoutes: ModulePlugin = async (app, { services }) => {
  const tags = ['integrations'];
  const status = { 200: TelegramStatusSchema };
  const base = '/integrations/telegram';

  app.get(base, { schema: { tags, response: status } }, () => services.telegram.status());

  app.patch(
    base,
    { schema: { tags, body: TelegramPreferencesUpdateSchema, response: status } },
    (request) => services.telegram.updatePreferences(request.body),
  );

  app.post(
    `${base}/connect`,
    { schema: { tags, body: TelegramConnectSchema, response: status } },
    (request) => services.telegram.connect(request.body.token),
  );

  app.post(`${base}/link`, { schema: { tags, response: status } }, () => services.telegram.link());

  app.post(`${base}/disconnect`, { schema: { tags, response: status } }, () =>
    services.telegram.disconnect(),
  );

  app.post(
    `${base}/test`,
    { schema: { tags, response: { 204: z.null() } } },
    async (_request, reply) => {
      await services.telegram.sendTest();
      return reply.status(204).send(null);
    },
  );
};

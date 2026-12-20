import { sql } from 'kysely';
import { z } from 'zod';
import type { Db } from '../../core/db/database.js';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';

const HealthSchema = z.object({
  status: z.enum(['ok', 'degraded']),
  database: z.enum(['up', 'down']),
  version: z.string(),
});

/** Liveness and database check for Docker and the reverse proxy. */
export const healthRoutes: FastifyPluginAsyncZod<{ db: Db; version: string }> = async (
  app,
  { db, version },
) => {
  app.get(
    '/health',
    { schema: { tags: ['system'], response: { 200: HealthSchema, 503: HealthSchema } } },
    async (_request, reply) => {
      try {
        await sql`SELECT 1`.execute(db);
        return { status: 'ok' as const, database: 'up' as const, version };
      } catch {
        return reply.status(503).send({ status: 'degraded', database: 'down', version });
      }
    },
  );
};

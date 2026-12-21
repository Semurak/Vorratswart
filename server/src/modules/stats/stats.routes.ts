import { StatsQuerySchema, StockStatsSchema, type StatsPeriod } from '@vorratswart/shared/contracts';
import type { ModulePlugin } from '../../core/http/types.js';

export const statsRoutes: ModulePlugin = async (app, { services }) => {
  app.get(
    '/stats',
    { schema: { tags: ['stats'], querystring: StatsQuerySchema, response: { 200: StockStatsSchema } } },
    (request) => services.stats.get(request.query.days as StatsPeriod),
  );
};

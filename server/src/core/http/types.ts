import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import type { AppServices } from '../../services.js';

/** Every module plugin receives the shared service registry. */
export type ModulePlugin = FastifyPluginAsyncZod<{ services: AppServices }>;

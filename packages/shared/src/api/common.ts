import { z } from 'zod';
import { isIsoDate } from '../dates.js';

export const IdSchema = z.coerce.number().int().positive();
export const IdParamsSchema = z.object({ id: IdSchema });
export type IdParams = z.infer<typeof IdParamsSchema>;

export const IsoDateSchema = z.string().refine(isIsoDate, 'Expected a date in YYYY-MM-DD format');

/** Trimmed, non-empty text. */
export const NameSchema = z.string().trim().min(1).max(120);
export const NoteSchema = z.string().trim().max(1000);

/** Records with booking history are archived instead, so statistics stay correct. */
export const DeleteResultSchema = z.object({ result: z.enum(['deleted', 'archived']) });
export type DeleteResult = z.infer<typeof DeleteResultSchema>;

/** Uniform error body for all API responses. */
export const ApiErrorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    details: z.unknown().optional(),
  }),
});
export type ApiError = z.infer<typeof ApiErrorSchema>;


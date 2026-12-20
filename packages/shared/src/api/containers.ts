import { z } from 'zod';
import { CODE_TYPES } from '../codes.js';
import { IdSchema, NameSchema, NoteSchema } from './common.js';
import { StockEntrySchema } from './stock.js';

export const CodeTypeSchema = z.enum(CODE_TYPES);

export const ContainerCodeSchema = z.object({
  id: IdSchema,
  type: CodeTypeSchema,
  value: z.string(),
  meta: z.record(z.string(), z.string()),
});
export type ContainerCode = z.infer<typeof ContainerCodeSchema>;

export const ContainerSchema = z.object({
  id: IdSchema,
  name: z.string(),
  size: z.string().nullable(),
  defaultLocationId: IdSchema.nullable(),
  note: z.string().nullable(),
  isArchived: z.boolean(),
  /** Own code for NFC tags and labels. Every container has exactly one. */
  ownCode: z.string(),
  /** URL written to NFC tags and labels. */
  tagUrl: z.string(),
  codes: z.array(ContainerCodeSchema),
  activeEntry: StockEntrySchema.nullable(),
});
export type Container = z.infer<typeof ContainerSchema>;

export const CodeInputSchema = z.object({
  type: CodeTypeSchema,
  value: z.string().trim().min(1).max(64),
  meta: z.record(z.string(), z.string().max(64)).default({}),
});
export type CodeInput = z.input<typeof CodeInputSchema>;

export const CreateContainerSchema = z.object({
  name: NameSchema,
  size: z.string().trim().max(32).nullable().optional(),
  defaultLocationId: IdSchema.nullable().optional(),
  note: NoteSchema.nullable().optional(),
  /** Additional identifiers, e.g. the Zwilling code just scanned. */
  codes: z.array(CodeInputSchema).max(10).default([]),
});
export type CreateContainerInput = z.input<typeof CreateContainerSchema>;

export const UpdateContainerSchema = CreateContainerSchema.omit({ codes: true })
  .partial()
  .extend({ isArchived: z.boolean().optional() });
export type UpdateContainerInput = z.input<typeof UpdateContainerSchema>;

export const ContainerQuerySchema = z.object({
  includeArchived: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
  occupied: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
});
export type ContainerQuery = z.input<typeof ContainerQuerySchema>;

/** Scanned text (QR or NFC URL) or the serial number of an NFC tag. */
export const ResolveCodeSchema = z
  .object({
    text: z.string().max(2048).optional(),
    nfcSerial: z.string().max(64).optional(),
  })
  .refine((v) => v.text !== undefined || v.nfcSerial !== undefined, {
    message: 'Provide text or nfcSerial',
  });
export type ResolveCodeInput = z.input<typeof ResolveCodeSchema>;

export const ParsedCodeSchema = z.object({
  type: CodeTypeSchema,
  value: z.string(),
  meta: z.record(z.string(), z.string()),
});

export const ResolveCodeResultSchema = z.discriminatedUnion('status', [
  z.object({ status: z.literal('found'), container: ContainerSchema }),
  /** Code recognized but not linked to a container yet. Contains all recognized identifiers. */
  z.object({ status: z.literal('unknown'), codes: z.array(ParsedCodeSchema) }),
  z.object({ status: z.literal('unrecognized') }),
]);
export type ResolveCodeResult = z.infer<typeof ResolveCodeResultSchema>;

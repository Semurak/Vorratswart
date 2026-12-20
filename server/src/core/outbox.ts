import { sql } from 'kysely';
import type { FastifyBaseLogger } from 'fastify';
import type { Db, Executor } from './db/database.js';
import type { Clock } from './clock.js';
import type { DomainEvents, EventTopic } from './events.js';
import { parseJson } from './json.js';

export type OutboxHandler<T extends EventTopic> = (
  payload: DomainEvents[T],
  meta: { id: number; attempt: number },
) => Promise<void>;

/** Writes an event in the caller's transaction, so it is only published if the change commits. */
export async function enqueueEvent<T extends EventTopic>(
  db: Executor,
  topic: T,
  payload: DomainEvents[T],
): Promise<void> {
  await db
    .insertInto('outbox')
    .values({ outb_topic: topic, outb_payload: JSON.stringify(payload) })
    .execute();
}

const MAX_ATTEMPTS = 10;
const BATCH_SIZE = 20;
const BASE_RETRY_MS = 30_000;
const MAX_RETRY_MS = 6 * 60 * 60 * 1000;

export function retryDelayMs(attempt: number): number {
  return Math.min(BASE_RETRY_MS * 2 ** (attempt - 1), MAX_RETRY_MS);
}

/**
 * Processes outbox events in the background with retries and exponential backoff.
 * Events without a registered handler are marked as `skipped`, so enabling an integration
 * later does not replay old events.
 *
 * Designed for a single app instance. Running several instances would need row locking
 * (SELECT … FOR UPDATE SKIP LOCKED).
 */
export class OutboxWorker {
  // Handlers are stored type-erased; `on()` keeps the public API type-safe.
  private readonly handlers = new Map<string, OutboxHandler<EventTopic>>();
  private timer: NodeJS.Timeout | undefined;
  private running: Promise<void> | undefined;
  private stopped = true;

  constructor(
    private readonly db: Db,
    private readonly clock: Clock,
    private readonly logger: FastifyBaseLogger,
    private readonly pollMs: number,
  ) {}

  on<T extends EventTopic>(topic: T, handler: OutboxHandler<T>): this {
    if (this.handlers.has(topic)) throw new Error(`Outbox handler for ${topic} already registered`);
    this.handlers.set(topic, handler as unknown as OutboxHandler<EventTopic>);
    return this;
  }

  start(): void {
    if (!this.stopped) return;
    this.stopped = false;
    this.schedule(0);
  }

  async stop(): Promise<void> {
    this.stopped = true;
    if (this.timer) clearTimeout(this.timer);
    await this.running;
  }

  private schedule(delayMs: number): void {
    if (this.stopped) return;
    this.timer = setTimeout(() => {
      this.running = this.processBatch()
        .then(() => undefined)
        .catch((error: unknown) => this.logger.error({ err: error }, 'Outbox batch failed'))
        .finally(() => this.schedule(this.pollMs));
    }, delayMs);
  }

  /** Processes due events once. Returns the number of events handled. */
  async processBatch(): Promise<number> {
    const now = this.clock.now();
    const events = await this.db
      .selectFrom('outbox')
      .selectAll()
      .where('outb_status', '=', 'pending')
      .where('outb_next_attempt_at', '<=', now)
      .orderBy('outb_id')
      .limit(BATCH_SIZE)
      .execute();

    for (const event of events) {
      const handler = this.handlers.get(event.outb_topic);
      if (!handler) {
        await this.db
          .updateTable('outbox')
          .set({ outb_status: 'skipped', outb_processed_at: now })
          .where('outb_id', '=', event.outb_id)
          .execute();
        continue;
      }

      const attempt = event.outb_attempts + 1;
      try {
        await handler(parseJson(event.outb_payload, {} as never), { id: event.outb_id, attempt });
        await this.db
          .updateTable('outbox')
          .set({ outb_status: 'done', outb_attempts: attempt, outb_processed_at: this.clock.now() })
          .where('outb_id', '=', event.outb_id)
          .execute();
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        const failed = attempt >= MAX_ATTEMPTS;
        this.logger.warn(
          { err: error, outboxId: event.outb_id, topic: event.outb_topic, attempt },
          failed ? 'Outbox event failed permanently' : 'Outbox event failed, will retry',
        );
        await this.db
          .updateTable('outbox')
          .set({
            outb_status: failed ? 'failed' : 'pending',
            outb_attempts: attempt,
            outb_last_error: message.slice(0, 2000),
            outb_next_attempt_at: new Date(this.clock.now().getTime() + retryDelayMs(attempt)),
          })
          .where('outb_id', '=', event.outb_id)
          .execute();
      }
    }
    return events.length;
  }
}

/** Removes processed events older than the given number of days. */
export async function pruneOutbox(db: Db, olderThanDays: number): Promise<void> {
  await db
    .deleteFrom('outbox')
    .where('outb_status', 'in', ['done', 'skipped'])
    .where('outb_created_at', '<', sql<Date>`NOW() - INTERVAL ${olderThanDays} DAY`)
    .execute();
}

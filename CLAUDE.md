# Vorratswart – conventions

Self-hosted pantry app. npm workspaces: `packages/shared`, `server`, `web`.

## Language
- All code is English: identifiers, columns, comments, tests, log and API error messages.
- Only user-facing UI text in `web/` (and UI label maps such as `UNIT_LABELS`) is German.

## Database
- Every table has a unique 4-character prefix; every column starts with it (`cont_name`).
- Foreign keys: own prefix + referenced primary key (`stoc_cont_id` -> `cont_id`).
- The prefix registry lives in `server/src/core/db/schema.ts`. Check it before adding a table.
- Never edit an applied migration. Add a new file in `server/src/core/db/migrations/` and register
  it in `migrator.ts`.
- Enum-like values are `varchar` columns validated by zod, so new values need no migration.
- Timestamps are `datetime(3)` in UTC; calendar dates (`*_stored_at`, `*_best_before`) are `date`.

## Server (`server/src`)
- Modular monolith: `modules/<name>/{<name>.repository,service,routes}.ts`.
- Repositories hold Kysely queries and receive an `Executor` (db or transaction).
  Services own business rules and transactions and map rows (prefixed) to DTOs (camelCase).
- Wire new services in `services.ts`, new routes in `app.ts` under `/api/v1`.
- External systems live in `integrations/<name>/` behind a gateway interface (see Alexa, Telegram) and
  react to outbox events; they never block or change a booking.
- Request and response schemas come from `@vorratswart/shared/contracts`.
- Side effects for other modules or integrations go through domain events
  (`core/events.ts`) written to the outbox in the same transaction; handlers are registered
  on the `OutboxWorker` in `main.ts`.
- Integration health problems (not stock changes) are reported through the `Notifier` port
  (`core/notifier.ts`); Telegram implements it.
- Throw `AppError` subclasses with a code from `ERROR_CODES`; the frontend maps codes to messages.

## Shared (`packages/shared`)
- `@vorratswart/shared`: helpers + types only (no zod at runtime, keeps the web bundle small).
- `@vorratswart/shared/contracts`: zod schemas, used by the server.

## Web (`web/src/app`)
- Standalone components, signals, `rxResource` for reads, OnPush, lazy routes per feature.
- API access only through `core/api/*.api.ts`; errors arrive as `ApiFailure` with a German message.
- Styling through the tokens in `src/styles.scss`; no literal colors in components.

## Checks
`npm run lint`, `npm run typecheck`, `npm test`, `npm run build`.

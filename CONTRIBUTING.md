# Contributing to Folioma

Thanks for your interest! Bug reports, fixes and features are welcome. For a large change, open an issue first so we can agree on the approach. [FEATURES_IDEAS.md](FEATURES_IDEAS.md) (in French) lists ideas that were never built.

## Setup

Follow the **Development** section of the [README](README.md#development). Build the libraries with `npm run build:libs` before running or type-checking an app: the apps use their compiled output.

## Ground rules

- **Shared logic goes in `libs/`.** Apps render and handle platform glue; computations live in the libraries so that web, mobile and API stay consistent. Libraries must not use platform APIs (`window`, `document`, `AsyncStorage`…).
- **Types first.** A data structure shared between packages, or between the API and its clients, is defined once in `libs/shared-types`.
- **Every API route has a client function.** A new route in `apps/backend` gets a matching function in `libs/api-client`; apps never call `fetch` on the API directly.
- **Web and mobile together.** A user-facing feature ships on both. If one platform has to wait, leave a `// TODO(platform): <reason>` comment.
- **French interface.** Every user-facing string is in French.
- **Colour palette.** Background `#1a1a2e`, surface `#16213e`, border `#0f3460`, accent `#e94560`.
- **No `any`.** Prefer narrowing and explicit interfaces over type assertions.
- **Premium checks** go through `hasPremiumAccess()` or the `requirePaid` middleware, never `tier === "paid"`: billing is off by default and every account then has Premium access.
- **Keep it simple.** No abstraction for a one-off, no handling for cases that cannot happen.

## Database migrations

- Add a SQL file to `apps/backend/drizzle/` (for example `0022_my_feature.sql`) and append it to `apps/backend/migrations.txt`.
- Make it re-runnable: `CREATE TABLE IF NOT EXISTS`, `CREATE INDEX IF NOT EXISTS`.
- Use `serial PRIMARY KEY` but never `nextval()`: the API allocates IDs with `nextId()` from `apps/backend/src/db/index.ts`.
- End each new table with `GRANT ALL ON TABLE "my_table" TO folioma_app;`, and do not grant anything on sequences.

## Before opening a pull request

```sh
npm run typecheck
npm run test:db:prepare -- --reset   # needs FOLIOMA_TEST_DATABASE_URL, see the README
npm test
npm run test:web                     # when you change the web app
```

Describe what changed and why, and add screenshots for visual changes.

By contributing, you agree that your contributions are licensed under the [AGPL-3.0](LICENSE).

# AGENTS.md

## Repo shape
- Two independent npm projects, no workspace tooling: `backend/` (Fastify + Prisma 7 + MySQL) and `frontend/` (React 19 + Vite + Tailwind v4). Root `package.json` only runs both with `concurrently`.
- Each dir has its own `package.json`, lockfile and `node_modules`; run `npm install` inside `backend/` and `frontend/` separately. Root `npm install` only installs `concurrently`.
- Real paths are `backend/src`, `backend/prisma`, `frontend/src`. `README.md` covers both but trusts `package.json` scripts over prose.

## Setup
- Backend needs `backend/.env` with `DATABASE_URL`, `FETCH_INTERVAL_MINUTES`, `API_PORT`, optional `API_HOST` (copy `backend/.env.example`), a MySQL database, then `npm run db:push` (runs `prisma db push && prisma generate`).
- Use `127.0.0.1` in `DATABASE_URL`, not `localhost` (documented MySQL resolution issue).
- Prisma 7 reads `DATABASE_URL` through `backend/prisma.config.ts`, so always run Prisma/npm scripts with cwd = `backend/`.
- `backend/src/generated/prisma` is git-tracked (the root `.gitignore` pattern `/src/generated/prisma` does not match it). After editing `prisma/schema.prisma`, regenerate and commit updated output. Imports use `../generated/prisma/client.js` with explicit `.js`.

## Commands
- Root: `npm run dev` (backend + frontend concurrently); `npm run dev:backend` / `npm run dev:frontend` for one side.
- Backend (`backend/`): `npm run dev` → API on `:3000`, Swagger at `/docs`, health at `/health`. Verify with `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm test`, `npm run build`.
- Quote maintenance: `npm run quotes:backfill [-- --symbol=AAPL] [-- --range=1y]` fills daily history; `npm run db:dedupe-quotes [-- --apply] [-- --symbol=AAPL]` collapses intraday rows (dry-run unless `--apply`).
- Frontend (`frontend/`): `npm run dev` → Vite `:5173`; it proxies `/api` to `:3000` and strips the prefix. Call the backend via relative `/api` (see `frontend/src/lib/api.ts`); never hardcode `localhost:3000`. Verify with `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm test`, `npm run build`.
- Tests are Vitest, colocated under `backend/tests/` and `frontend/tests/` (outside `src`, so `tsc -b` does not typecheck them). Vite dev does not typecheck.
- CI (`.github/workflows/ci.yml`) runs typecheck, lint, format check, tests and build for both dirs on Node 22.
- Deploy: `deploy/proxmox/stock-lab.sh` creates a Proxmox LXC (modes `interactive`/`default`/`external`/`advanced`/`noninteractive`, `CT_*` vars), clones the repo in the CT and runs `deploy/install.sh`; `deploy/update.sh` updates an existing install and installs `stock-lab-update`. Nginx/systemd templates live in `deploy/`. The curl-to-bash URLs target `main`, so they only work after the changes are pushed.
- Deploy DB modes: `install.sh` defaults to `DB_MODE=local` (installs MariaDB, creates DB/user, writes `backend/.env`). `DB_MODE=external` skips MariaDB and uses `STOCK_LAB_ENV_FILE` (full env file pushed to `/root/stock-lab.env`, copied and deleted), `DATABASE_URL`, or `DB_HOST`/`DB_PORT`/`DB_NAME`/`DB_USER`/`DB_PASSWORD`. The external DB/user must already exist and have DDL privileges because install runs `prisma db push`. No SSL menu: use `DATABASE_URL` params, noting `@prisma/adapter-mariadb` (`ssl=true`) and Prisma CLI (`sslaccept`/`sslmode`) may differ. `run_as` unsets DB env vars so Prisma/`dotenv` reads `backend/.env`.

## Conventions and gotchas
- Backend formatting: double quotes, semicolons, trailing commas, print width 100 (`.prettierrc`); ESLint enforces `prettier/prettier` as an error. Frontend mirrors it with its own `.prettierrc`.
- Route modules in `backend/src/api/routes/*.ts` are registered manually in `backend/src/api/server.ts`; add new routes there. `/health` lives directly in `server.ts`.
- Prisma `Decimal`/`BigInt` values must be converted with `Number()` before returning JSON (see route `mapRow`/`mapPosition` helpers).
- Schedulers start on boot (quotes immediately, dividends/profiles staggered, forex awaited), so startup needs DB + network. Forex imports full history from 2020 only when `exchange_rates` is empty; daily pairs are extended dynamically with each symbol currency.
- Admin observability: schedulers run through `services/taskRunner.ts` (`runTask`), which writes `sync_runs`; fetchers accept an `onError` callback so `sync_incidents` stores the real error. `recordIncident` attaches the current `runId` via `AsyncLocalStorage`; `utils/fetchError.ts` adds HTTP/code/URL context. Read-only endpoints live in `api/routes/admin.ts` (`/admin/overview`, `/freshness`, `/runs`, `/runs/:id`, `/incidents`) and are registered in `server.ts`. Retention/threshold env vars are documented in `.env.example`.
- Import pause: Admin can pause/resume imports via `/admin/imports`; state is a file flag `backend/.imports-paused` (override `IMPORT_CONTROL_FILE`), independent of DB backups. `runTask`, `backfillSymbolHistory` and `refreshCurrencyPair` skip while paused; running tasks finish normally.
- Backups: `deploy/backup.sh` / `deploy/restore.sh` are installed as `stock-lab-backup` / `stock-lab-restore` by install/update. They read `DATABASE_URL` from `backend/.env`, use a temp defaults-extra-file, store gzipped dumps in `/opt/stock-lab/backups` (`BACKUP_DIR`, `BACKUP_KEEP_DAYS`), and install `mariadb-client` even for external DB. Restore pauses imports, stops/starts `stock-lab-api` if active, and leaves imports paused.
- `node-cron 4.2.1` computes weekday expressions incorrectly (e.g. `0 8 * * 0` returns 2034). Profiles and forex use a daily cron plus an in-callback weekday check, with an explicit `nextRun` (`services/schedule.ts`). Do not reintroduce weekday-restricted cron expressions.
- `stocks` stores **one row per symbol per trading day**. `quoteScheduler` reuses the canonical day timestamp (`services/quoteStorage.ts`) so polling every N minutes updates today's row instead of inserting new ones. `stocks.timestamp` is the daily bar/session time, not the last poll time.
- Adding a symbol triggers a background backfill (`services/quoteHistory.ts`); existing symbols need `quotes:backfill`. To normalize legacy intraday data: dedupe first (`db:dedupe-quotes --apply`), then backfill so each day gets Yahoo's final OHLCV. `db:dedupe-quotes --apply` is destructive and writes a JSON backup to `backend/backups/` (gitignored).
- Portfolio currency conversion lives in `backend/src/services/currency.ts` via `getEurRate`: EUR→1, `GBX`/`GBp`→GBP/EUR÷100, otherwise `<currency>/EUR` (or its inverse). Yahoo returns `GBp` for pence; normalize with `normalizeCurrency` (do not just uppercase). Missing rates return `null` (UI shows “—”), never an incorrect USD fallback.
- Valuation: `Symbol` stores Yahoo's `peRatio` (trailing), `forwardPeRatio`, `trailingEps` and `forwardEps`. Dashboard/Symbol calculate current P/E via `services/valuation.ts` (`calculatePe`, pence-aware); negative/zero EPS returns `null` and the UI shows “—”. Profile data is refreshed weekly, so EPS can lag the latest price.
- Forex pairs are dynamic: `forexScheduler` adds `<symbol currency>/EUR`; `GET /forex` lists stored pairs and `refreshCurrencyPair` fetches a new currency pair when a symbol is added. `normalizeExchangeCurrency` maps `GBp`/`GBX` to `GBP` for Frankfurter.
- Request validation uses Fastify JSON schemas: `shares` and `exchangeRate` must be > 0; keep `minimum`/`exclusiveMinimum` when adding numeric fields.
- `backend/tsconfig.json` uses `rootDir: "."`, so `npm run build` emits `dist/src/index.js`; `npm run start` points there. `npm run symbol:add` runs through `tsx`.

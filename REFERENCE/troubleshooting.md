# Troubleshooting

**When to read this:** Debugging issues, fixing deployment problems, or resolving integration errors.

**Related documents:**
- [CLAUDE.md](../CLAUDE.md) — Project navigation index
- [environment-setup.md](./environment-setup.md) — Environment and secrets configuration

---

## Known issues

### `bun run test:coverage` exits with code 1

`workerd` (the Cloudflare Workers runtime) does not support the Chrome DevTools Protocol session methods that the v8 coverage provider requires. Running `bun run test:coverage` produces:

```
Session method is not implemented
```

This is a known `@cloudflare/vitest-pool-workers` limitation — not a bug in our code. Coverage HTML is still generated for the `shared` and `client` pools. Use `bun run test` for normal test runs; coverage reports are informational only.

See [TD-017 (#38)](https://github.com/mannepanne/hnefatafl-game/issues/38).

### `bun test` vs `bun run test`

`bun test` invokes Bun's built-in test runner, which ignores `vitest.config.ts` entirely. Workers tests silently fail or don't run at all. Always use `bun run test`.

### CSRF middleware rejects requests in tests

State-mutating routes (`POST`, `DELETE`, `PATCH`) require an `Origin` header matching `APP_URL`. If a test is getting a `403 Forbidden` unexpectedly:

```typescript
// Add this header to POST/DELETE/PATCH requests in worker tests
headers: { "Content-Type": "application/json", Origin: new URL(env.APP_URL).origin }
```

Read `env.APP_URL` at runtime rather than hardcoding a URL. `@cloudflare/vitest-pool-workers` loads `.dev.vars` during test runs, so `.dev.vars` overrides the `APP_URL` in `wrangler.test.toml`. Tests that hardcode the production URL will get a `403` whenever `.dev.vars` is present locally.

### Worker test: `env.SESSION_SECRET` type error

`SESSION_SECRET` is declared as a Wrangler secret and typed as `string` in `worker-configuration.d.ts`. In tests, `env` is typed as `Env` which includes it, but TypeScript may complain depending on import context. Cast as needed:

```typescript
const secret = (env as unknown as { SESSION_SECRET: string }).SESSION_SECRET;
```

---

## Local development

### `wrangler dev` says "no D1 database"

Run the local migration once:

```bash
bunx wrangler d1 migrations apply DB --local
```

Local D1 is stored in `.wrangler/state/` (gitignored) and only exists after the first migration run.

### Port already in use

```bash
lsof -ti:5173 | xargs kill -9   # Kill whatever is on Vite's default port
pkill -f wrangler                # Kill any stray Wrangler processes
```

### Local secrets not being picked up

`.dev.vars` is read at process start. Restart `bun run dev` after editing it. Verify the file exists at the project root (not inside `src/`).

### `wrangler types` out of date

After editing `wrangler.toml` (new binding, new variable), regenerate the Worker types:

```bash
bun run cf-typegen    # runs wrangler types
```

This writes `worker-configuration.d.ts` (gitignored). The `postinstall` script runs this automatically after `bun install`.

---

## Testing

### Tests pass locally but fail in CI

- Check that `SESSION_SECRET` is set in `wrangler.test.toml` (under `[vars]`) — it needs a non-empty value for HMAC tests to work
- Check for race conditions: each test should set up its own D1 state; shared state between tests causes ordering-dependent failures
- Verify `wrangler.test.toml` is in sync with `wrangler.toml` — see [TD-017 (#38)](https://github.com/mannepanne/hnefatafl-game/issues/38)

### Coverage not meeting targets

```bash
bun run test:coverage
open coverage/index.html   # Browse the HTML report
```

The worker pool's coverage is incomplete due to the v8 limitation above. Focus coverage efforts on the `shared` and `client` pools; worker route coverage is verified by functional tests even if not reflected in the report.

### Running a single test file

```bash
bunx vitest run tests/worker/auth.test.ts
bunx vitest run tests/shared/game/engine.test.ts
```

---

## Build and deployment

### Build failure: TypeScript errors

```bash
bun run typecheck    # tsc --noEmit — shows all type errors before build
bun run build        # Vite build; fails on type errors too
```

Common causes: missing imports after adding a new route to `index.ts`, or a Drizzle schema change that invalidates raw SQL column names elsewhere.

### Deploy fails: Cloudflare API token permissions

The deploy job requires three permissions on the token:
- Workers Scripts: Edit
- D1: Edit
- Workers KV Storage: Edit

Recreate the token in Cloudflare dashboard → My Profile → API Tokens and update `CLOUDFLARE_API_TOKEN` in GitHub Secrets.

### Manual redeploy (no empty commit needed)

```bash
bunx wrangler rollback           # Roll back to the previous deployment (fastest)
# OR
bun run deploy                   # Deploy current local build
```

See [TD-003 (#27)](https://github.com/mannepanne/hnefatafl-game/issues/27) for why `workflow_dispatch` isn't enabled in CI.

### Smoke test fails after deploy

The CI smoke test hits `GET /api/health` with five retries. If it still fails:
1. Check `bunx wrangler deployments list` for the last successful deploy
2. Check Worker logs in the Cloudflare dashboard for error details
3. `bunx wrangler rollback` to the previous version while investigating

### Security headers missing on `/` but present on SPA routes (`/rules`) and `/api/*`

**This is a Worker-bypass, not a cache problem — check it first.** With a Worker + an `[assets]` binding, Cloudflare's default is to serve any request that matches a physical file (like `/` → `index.html`) **directly from the asset layer, without invoking the Worker**. So `withSecurityHeaders()` never runs on the root document, while paths with no matching file (`/rules`, `/api/health`) do hit the Worker and get the headers. Diagnose by comparing:

```bash
curl -sI https://hnefatafl.hultberg.org/        | grep -i content-security-policy   # was empty
curl -sI https://hnefatafl.hultberg.org/rules   | grep -i content-security-policy   # present
```

If `/` is bare while `/rules` carries the CSP, the Worker is being bypassed. The fix is `run_worker_first = true` under `[assets]` in `wrangler.toml` (and `wrangler.test.toml`), which forces the Worker to run on every request. See [ADR: 2026-05-29-security-response-headers.md](./decisions/2026-05-29-security-response-headers.md). Security headers themselves are set in `src/worker/middleware/security-headers.ts`.

### Header / HTML change deployed but the live site still shows the old version

The root HTML is served through the Cloudflare edge cache (`cf-cache-status: HIT` on the response). Once the Worker bypass above is ruled out, a stale cached copy can still mask a change to response headers or `index.html` — e.g. a [securityheaders.com](https://securityheaders.com/) rescan showing the pre-change grade:

```bash
curl -sI https://hnefatafl.hultberg.org/ | grep -i cf-cache-status   # HIT = serving cached
```

Purge via the Cloudflare dashboard (Caching → Configuration → Purge Everything) and re-check. Note: a purge does **not** fix the Worker-bypass case above — the re-fetched asset still skips the Worker.

---

## Authentication / session issues

### Magic link email not arriving

1. Check `EMAIL_PROVIDER` in `.dev.vars` — if it is `dev`, links are printed to the console only
2. Check the Worker logs in dev for the printed URL and open it manually
3. If `EMAIL_PROVIDER=cloudflare`, verify the Email Sending binding is active in the Cloudflare dashboard
4. Check rate limits: 5 magic links per email per hour, 20 per IP per hour (KV-backed, eventually consistent)

### Magic-link click does nothing / user stays signed out

Two known causes:

**1. Cloudflare SPA fallback intercepting the verify URL**
`not_found_handling = "single-page-application"` in `wrangler.toml` causes Cloudflare to serve `index.html` for any path that doesn't match a static file — including any `/api/` path. Browser navigation hits this fallback before the Worker sees the request. The fix (in place since PR #23) is that the email link points to `/auth/verify` (a SPA path); the SPA renders a `VerifyPage` which calls `fetch('/api/auth/verify?token=…')` via JS — JS fetch calls bypass the SPA fallback and reach the Worker. If this pattern ever needs revisiting, see [ADR: 2026-05-23-cloudflare-spa-fallback-routing.md](./decisions/2026-05-23-cloudflare-spa-fallback-routing.md).

**2. Gmail / email-scanner pre-consuming the token**
Gmail's link-scanning bot (Google LLC, ASN 15169) fetches links ~2 seconds after delivery. It fetches HTML only and does not execute JS, so the PR #23 SPA approach means Gmail's bot never calls `/api/auth/verify` — the token is preserved. For other scanner clients that do execute JS, the token will be consumed first and the user lands on the "link has expired" prompt; the fix is to request a fresh link.

If users report sign-in silently failing after an email link click, check `wrangler tail` for whether `GET /api/auth/verify` is being logged at all — if absent, the SPA fallback is intercepting the request.

### Session cookie not being set

- Verify the verify endpoint redirects to `APP_URL` after setting the cookie
- In dev, `APP_URL` must be `http://localhost:5173` (or whatever port Vite is on) — check `.dev.vars`
- The `hs` cookie is `HttpOnly` and `SameSite=Lax`; it won't appear in `document.cookie` or in browser devtools' JS console — check the Application → Cookies panel

### User stays "signed in" after account deletion

This was a known bug fixed in Phase 5 Chunk 3 (post-review). The `DELETE /api/profile/me` endpoint now clears the `hs` session cookie in the same response. If this is happening in production, check that the latest code is deployed.

---

## Database

### D1 migration: how to apply

```bash
bunx wrangler d1 migrations apply DB --local    # Local Miniflare D1
bunx wrangler d1 migrations apply DB --remote   # Production D1
```

Migrations are tracked by a `d1_migrations` table in D1 — already-applied migrations are skipped. Do not use `drizzle-kit migrate` for deployments; use wrangler only.

### Inspect the local D1 database

```bash
bunx wrangler d1 execute hnefatafl-db --local \
  --command="SELECT name FROM sqlite_master WHERE type='table'"
```

### Foreign key constraints not firing

D1 does not enable FK enforcement by default. Use `PRAGMA foreign_keys = ON` as the first statement in a `db.batch()` call when a cascade delete is needed. See `src/worker/routes/profile.ts` for the pattern.

---

## When all else fails

1. **Read the error message** — Hono and Cloudflare Workers tend to produce clear errors; look for them in `wrangler dev` output or the Cloudflare Workers dashboard Logs tab
2. **Check recent changes** — `git log --oneline -10` and `git diff HEAD~1` narrow down what changed
3. **Isolate** — reproduce with the smallest possible request; `curl` directly against `localhost:5173` is faster than debugging through the browser
4. **Restart clean** — `rm -rf .wrangler && bun run dev` clears all local Miniflare state including D1 and KV; rerun migrations after

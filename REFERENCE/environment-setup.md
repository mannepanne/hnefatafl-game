# Environment setup

**When to read this:** Setting up local development, provisioning Cloudflare resources, configuring secrets, or deploying to production.

**Related documents:**
- [CLAUDE.md](./../CLAUDE.md) — Project navigation index
- [troubleshooting.md](./troubleshooting.md) — Common issues and solutions
- [ADR: Cloudflare-only stack](./decisions/2026-05-12-cloudflare-only-stack.md) — Why everything is on Cloudflare
- [ADR: Email provider abstraction](./decisions/2026-05-12-email-provider-abstraction.md) — Cloudflare Email Sending primary, Resend fallback

---

## At a glance

Everything runs on Cloudflare. There are no external services to wire up in Phase 1.

| Resource | Used for | Added in |
|---|---|---|
| Cloudflare Worker | SPA host + API | Phase 1 |
| Static Assets binding | Serves the built React SPA | Phase 1 |
| D1 database | SQLite, primary data store | Phase 1 (real schema added in Phase 4) |
| KV namespace | Magic-link tokens, rate-limit buckets | Phase 1 (rate-limit keys active from Phase 3; magic-link tokens active from Phase 5) |
| Custom Domain | `hnefatafl.hultberg.org` | Phase 1 |
| Email Sending (beta) | Magic-link emails | Phase 5 ✓ |
| `SESSION_SECRET` | HMAC-signed session cookies | Phase 5 ✓ |
| R2 bucket | Deferred — Phase 7 textures ship as bundled static assets via `[assets]` binding | Phase 8 (if needed) |
| Resend (`hultberg.org`) | Email fallback | Phase 5 (deferred — see ADR) |
| Turnstile | Bot protection for the contact form | Phase 8 ✓ |

**Cost:** Cloudflare Free plan only. Anything that would push us off the free tier needs an ADR.

---

## Prerequisites

Install once on your dev machine:

```bash
# Bun (package manager + script runner)
curl -fsSL https://bun.sh/install | bash

# Wrangler (Cloudflare CLI) is installed as a project dev dependency.
# Run it as `bunx wrangler ...` from the project root — no global install needed
# (and `bunx` guarantees the version matches CI). Global install is optional.

# GitHub CLI (for PR workflow)
brew install gh
```

You also need:

- A Cloudflare account (Free plan is fine) with Workers enabled.
- The `hultberg.org` zone on Cloudflare DNS (already in place).
- `gh auth login` completed.

---

## First-time Cloudflare setup

These commands provision the Cloudflare resources Phase 1 needs. Run them **once**, from the project root, while authenticated.

### 1. Authenticate

```bash
bunx wrangler login
```

Opens a browser, asks you to authorise Wrangler against your account. The session is stored in `~/.wrangler/`.

### 2. Create the D1 database

```bash
bunx wrangler d1 create hnefatafl-db
```

Output looks like:

```toml
[[d1_databases]]
binding = "DB"
database_name = "hnefatafl-db"
database_id = "abcdef12-3456-7890-abcd-ef1234567890"
```

Copy the `database_id` into `wrangler.toml` (replacing the placeholder). The `binding = "DB"` and `database_name = "hnefatafl-db"` should already match.

### 3. Create the KV namespace

```bash
bunx wrangler kv namespace create "hnefatafl-kv"
```

Output:

```toml
[[kv_namespaces]]
binding = "hnefatafl_kv"
id = "0123456789abcdef0123456789abcdef"
```

Copy **only** `id` into `wrangler.toml` (replacing the placeholder). Keep our `binding = "KV"` line — Cloudflare's auto-derived snake_case suggestion is ignored. The string `"hnefatafl-kv"` is the dashboard display title; it disambiguates this namespace from any other Worker on the same account.

### 4. Apply the initial D1 migration

Two migration files create the real schema:

- `src/db/migrations/0000_orange_vindicator.sql` — Drizzle-generated DDL. Creates `game_results`, `leaderboard_profiles`, and `site_stats` (with CHECK constraints). Also drops the legacy `_pipeline_check` placeholder table if present.
- `src/db/migrations/0001_site_stats_seed.sql` — Hand-authored. Seeds the `site_stats` singleton row (`INSERT OR IGNORE INTO site_stats (id) VALUES (1)`). `INSERT OR IGNORE` is idempotent so it is safe on replays and CI double-applies.

**Note:** `db:apply:local` uses `wrangler d1 migrations apply` (folder-based, tracked via a `d1_migrations` table in D1), not `drizzle-kit migrate`. The Drizzle journal (`src/db/migrations/meta/_journal.json`) only lists `0000_orange_vindicator` — this is intentional. Do not run `drizzle-kit migrate` for deployments.

```bash
# Apply locally (Miniflare-backed D1, file under .wrangler/state/)
bunx wrangler d1 migrations apply DB --local

# Apply to remote (production D1)
bunx wrangler d1 migrations apply DB --remote
```

`DB` is the **binding** (matches `wrangler.toml`), which is what wrangler resolves against. `hnefatafl-db` (the database name) also works.

### 5. Deploy the Worker

```bash
bun run deploy
```

This builds the SPA (`vite build`) and deploys the Worker plus its static assets to `hnefatafl-game.<account-subdomain>.workers.dev`.

Hit the health endpoint to confirm:

```bash
curl https://hnefatafl-game.<account-subdomain>.workers.dev/api/health
# {"ok":true}
```

### 6. Wire the Custom Domain

In the Cloudflare dashboard:

1. **Workers & Pages → hnefatafl-game → Settings → Triggers → Custom Domains → Add Custom Domain**
2. Enter `hnefatafl.hultberg.org`.
3. Cloudflare provisions the cert and adds the DNS record automatically (because `hultberg.org` is already on Cloudflare DNS).

The `*.workers.dev` URL remains live and serves as the SSL fallback if the custom domain misbehaves.

Verify:

```bash
curl https://hnefatafl.hultberg.org/api/health
# {"ok":true}
```

---

## Local development

### `.dev.vars`

The file lives at the project root and is gitignored. Copy `.dev.vars.example` to `.dev.vars` and fill in any values you need for local work:

```bash
cp .dev.vars.example .dev.vars
```

Wrangler auto-loads `.dev.vars` when running `wrangler dev` or `vite dev` with the Cloudflare plugin.

From Phase 5 onward the following variables are relevant:

| Variable | Dev default | Purpose |
|---|---|---|
| `EMAIL_PROVIDER` | `dev` | `dev` prints links to the console; `cloudflare` sends real emails |
| `APP_URL` | `http://localhost:5173` | Base URL used to construct magic-link verify URLs |
| `SESSION_SECRET` | any long random string | Signs HMAC-SHA256 session cookies — **must be secret in production** |
| `TURNSTILE_SECRET_KEY` | Turnstile test secret key | Server-side Turnstile verification — **must be secret in production** |
| `VITE_TURNSTILE_SITE_KEY` | Turnstile test site key | Public site key embedded in the client bundle at build time |

**`SESSION_SECRET` and `TURNSTILE_SECRET_KEY` in production** are set via `bunx wrangler secret put` (see [Production secrets](#production-secrets) below), not in `.dev.vars` or `wrangler.toml`.

**`VITE_TURNSTILE_SITE_KEY` is different:** it is a Vite build-time variable (prefixed `VITE_`), not a Worker runtime secret. Wrangler `[vars]` are Worker runtime variables; they are not injected into the Vite bundle. For production, set `VITE_TURNSTILE_SITE_KEY` as a build environment variable in the Cloudflare dashboard under **Workers & Pages → hnefatafl-game → Settings → Build → Variables**. For local dev it lives in `.dev.vars` and Vite picks it up automatically.

Turnstile test keys (always pass, use for local dev and CI):
- Site key: `1x00000000000000000000AA`
- Secret key: `1x0000000000000000000000000000000AA`

See the [Cloudflare Turnstile testing docs](https://developers.cloudflare.com/turnstile/troubleshooting/testing/) for the full set of test keys.

### Running the dev server

```bash
bun install
bun run dev
```

The `@cloudflare/vite-plugin` runs Vite and the Worker together against a local Miniflare runtime. You get:

- Hot module reload for the React SPA.
- The real Worker (Hono) handling `/api/*`.
- Local D1 and KV bindings (state stored in `.wrangler/state/` — gitignored).

Open the URL it prints (typically `http://localhost:5173`).

### Useful commands

```bash
bun run dev            # Vite + Worker, HMR, local D1/KV
bun run build          # Vite build only (outputs dist/)
bun run deploy         # Build + wrangler deploy
bun run test           # Vitest, both pools (workers + node)
bun run test:watch     # Watch mode
bun run test:coverage  # Coverage report
bun run typecheck      # tsc --noEmit
bun run db:generate    # drizzle-kit generate (emits SQL into migrations dir)
bun run db:apply:local # wrangler d1 migrations apply --local
bun run db:apply       # wrangler d1 migrations apply --remote
```

---

## Production secrets

Use `bunx wrangler secret put` for anything sensitive. They're encrypted at rest in Cloudflare and surface as environment variables on the Worker.

```bash
# Phase 5 — required
bunx wrangler secret put SESSION_SECRET   # generate with: openssl rand -base64 48

# Phase 5 — required if EMAIL_PROVIDER=resend (fallback only — see ADR)
bunx wrangler secret put RESEND_API_KEY

# Phase 8 — required (contact form bot protection)
bunx wrangler secret put TURNSTILE_SECRET_KEY
```

**Note:** `VITE_TURNSTILE_SITE_KEY` is a Vite build-time variable, not a Worker secret — set it in the Cloudflare dashboard under **Workers & Pages → hnefatafl-game → Settings → Build → Variables**, not via `wrangler secret put`. See the [Local development](#local-development) section for details.

Generate a strong `SESSION_SECRET`:

```bash
openssl rand -base64 48
```

List what's currently set:

```bash
bunx wrangler secret list
```

**Never put secrets in `wrangler.toml`** — that file is committed to git. Secrets only live in `.dev.vars` (local, gitignored) or `bunx wrangler secret put` (production).

---

## Admin bootstrap

The admin flag is set by direct SQL — there is no UI or API to promote a user to admin. Run this once after first creating an account:

```bash
# First confirm the account exists and check current state
bunx wrangler d1 execute hnefatafl-db --remote --command "SELECT user_id, email, is_admin FROM leaderboard_profiles WHERE email = 'magnus.hultberg@gmail.com'"

# Grant admin access
bunx wrangler d1 execute hnefatafl-db --remote --command "UPDATE leaderboard_profiles SET is_admin = 1 WHERE email = 'magnus.hultberg@gmail.com'"
```

Only one admin is expected. The `is_admin` flag cannot be set or changed via any API endpoint.

---

## CI / GitHub Actions secrets

CI runs two jobs:

1. **`ci`** — install → typecheck → test → build. Runs on every push and PR.
2. **`deploy`** — `bun run deploy` (Wrangler) + smoke test (`GET /api/health`). Runs only on push to `main`, after `ci` passes.

Merging to `main` automatically deploys to production. For manual deploys: `bun run deploy`.

**Actions are pinned to commit SHAs** (not floating `@v4`/`@v2` tags) — see `.github/workflows/ci.yml` for current pins. Bump alongside dependency updates; Dependabot/Renovate handles this automatically once configured.

**If a deploy fails:** the smoke test retries five times with backoff. If it still fails, two recovery paths:

1. **`bunx wrangler rollback`** — rolls back to the previous deployment on Cloudflare (fastest; no commit needed)
2. **Revert and redeploy** — `git revert HEAD && git push` triggers a fresh CI + deploy run

Two repository secrets and one variable are required in **GitHub → Settings → Secrets and variables → Actions**:

| Name | Type | Where to get it |
|---|---|---|
| `CLOUDFLARE_API_TOKEN` | Secret | Cloudflare dashboard → My Profile → API Tokens → Create Token |
| `CLOUDFLARE_DATABASE_ID` | Secret | Output of `wrangler d1 create` (step 2 above) |
| `CLOUDFLARE_ACCOUNT_ID` | Variable | Cloudflare dashboard → Workers & Pages → right sidebar, "Account ID" |

For `CLOUDFLARE_API_TOKEN`, use a **Custom Token** with this minimum scope:

- **Permissions:**
  - Account → Workers Scripts → Edit
  - Account → D1 → Edit
  - Account → Workers KV Storage → Edit
- **Account Resources:** Include → \<your account\>
- **TTL:** leave unbounded, or pin it to a year and rotate annually

(Workers Scripts:Edit is required for CI to deploy. D1:Edit lets CI run remote migrations. Workers KV Storage:Edit covers future KV-touching migrations. No Zone resources needed — the Custom Domain attaches the Worker directly without DNS API calls at deploy time.)

---

## Project conventions

### Files that must stay out of git

`.gitignore` covers:

```
node_modules/
dist/
.wrangler/          # Miniflare state, includes local D1/KV data
.dev.vars           # local secrets
.dev.vars.*         # any variant
coverage/
.DS_Store
```

### Files that go in git

- `wrangler.toml` — contains binding **names** and **IDs** (IDs are not secrets; they're stable handles).
- `drizzle.config.ts` — schema location, dialect, out-dir for migrations.
- `src/db/migrations/*.sql` — checked-in, deterministic.

---

## Troubleshooting

### `wrangler dev` says "no D1 database with id …"

Run `bunx wrangler d1 migrations apply DB --local` once — local D1 only exists after the first migration runs.

### Custom Domain shows "522" or doesn't resolve

Wait 1–2 minutes after adding it; Cloudflare provisions the cert on first request. If it persists, fall back to the `*.workers.dev` URL and check **Workers & Pages → hnefatafl-game → Settings → Triggers**.

### Local secrets aren't being picked up

`.dev.vars` is read at process start. Restart `bun run dev` after changing it.

### `wrangler` is using the wrong account

```bash
bunx wrangler whoami
bunx wrangler logout && bunx wrangler login   # if you need to switch
```

### CI fails with "401 Unauthorized" against Cloudflare

The API token in `CLOUDFLARE_API_TOKEN` is missing one of `Workers Scripts:Edit`, `D1:Edit`, or `Workers KV Storage:Edit`, or has been rotated. Recreate it and update the GitHub secret.

---

## Reference: full Cloudflare resource list

For the curious or the future-self resurrecting this project:

```bash
# What's bound to the Worker
bunx wrangler types         # regenerates worker-configuration.d.ts from wrangler.toml

# D1
bunx wrangler d1 list
bunx wrangler d1 info hnefatafl-db
bunx wrangler d1 execute hnefatafl-db --remote --command="SELECT name FROM sqlite_master WHERE type='table'"

# KV
bunx wrangler kv namespace list
bunx wrangler kv key list --binding=KV --remote

# Secrets
bunx wrangler secret list

# Deployments
bunx wrangler deployments list
```

---

**Update this document** whenever a new Cloudflare resource is added, a new secret is introduced, or a setup step changes. The Phase-by-Phase table at the top is the canonical inventory.

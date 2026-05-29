# Testing strategy

**When to read this:** Writing tests, setting up test coverage, or implementing TDD workflow.

**Related documents:**
- [CLAUDE.md](./../CLAUDE.md) — Project navigation index
- [pr-review-workflow.md](./pr-review-workflow.md) — PR review process

---

## Philosophy

Tests serve dual purposes:

1. **Validation** — verify code works correctly
2. **Directional context** — guide AI agents on what to build and how

Write tests first (TDD). Tests are living specifications — before writing implementation, define what should happen in the happy path and what should happen in error cases.

---

## Test framework

**Runner:** [Vitest](https://vitest.dev/) with three pools configured in `vitest.config.ts`.

**Commands:**
```bash
bun run test           # Run all three pools
bun run test:watch     # Watch mode
bun run test:coverage  # Coverage report (see known issue below)
bun run typecheck      # tsc --noEmit
```

> **Critical:** use `bun run test`, NOT `bun test`. `bun test` invokes Bun's own test runner, which ignores the Vitest config and fails silently on Workers tests.

---

## Three pools

### 1. `worker` — Cloudflare Workers runtime

**Config:** `@cloudflare/vitest-pool-workers` plugin, `wrangler.test.toml`
**Files:** `tests/worker/**/*.test.ts`
**Runtime:** `workerd` (the real Cloudflare Workers runtime via Miniflare)
**What it covers:** Hono route handlers, auth, session middleware, CSRF middleware, D1 queries, KV operations, email sending

Workers tests get real D1 and KV bindings (backed by Miniflare's in-memory state). No mocking of the database layer — tests hit a real SQLite schema. This means:

- `env.DB` is a real D1 database with the schema from `wrangler.test.toml`
- `env.KV` is a real KV namespace
- Tests can use `env.DB.prepare(...).run()` for setup and teardown
- Session cookies: import `createSession` from `@/worker/auth/session` and mint them with `env.SESSION_SECRET`

```typescript
// How to mint a session cookie in a worker test
async function makeSessionCookie(): Promise<string> {
  const secret = (env as unknown as { SESSION_SECRET: string }).SESSION_SECRET;
  const token = await createSession(TEST_USER_ID, secret);
  return `hs=${token}`;
}
```

**Current test files:**
- `auth.test.ts` — magic-link request/verify/sign-out/me routes
- `csrf.test.ts` — CSRF middleware
- `d1-binding.test.ts` — D1 connectivity smoke test
- `email.test.ts` — Emailer interface + dev/cloudflare/resend providers
- `fallthrough.test.ts` — SPA fallthrough routing
- `games.test.ts` — POST /api/games (game result recording)
- `health.test.ts` — GET /api/health
- `kv-binding.test.ts` — KV connectivity smoke test
- `profile.test.ts` — DELETE /api/profile/me (account deletion + cascade)
- `security-headers.test.ts` — security response headers (CSP, referrer, frame, content-type) on API and asset paths
- `session.test.ts` — session middleware (cookie read, HMAC verify, sliding refresh)
- `stats.test.ts` — GET/POST /api/stats/anonymous-games
- `token.test.ts` — magic-link token helpers (generate, store, consume)

### 2. `shared` — Node environment

**Config:** standard Vitest, `environment: "node"`
**Files:** `tests/shared/**/*.test.ts`
**What it covers:** Pure TypeScript — game engine, AI, session crypto helpers

No browser or Worker APIs. Use this pool for anything in `src/shared/`.

**Current test files:**
- `tests/shared/game/` — engine logic, AI difficulty, capture rules, win conditions, reference positions, performance (opt-in)

### 3. `client` — jsdom environment

**Config:** standard Vitest, `environment: "jsdom"`, `setupFiles: ["tests/client/setup.ts"]`
**Files:** `tests/client/**/*.test.ts`
**What it covers:** React hooks, components, client state

**Current test files:**
- `tests/client/hooks/` — `useGame` and related hooks
- `tests/client/components/` — React component tests
- `tests/client/state/` — client state helpers

---

## Coverage

**Targets:** 95%+ lines/functions/statements, 90%+ branches.

**Known issue — coverage exits with code 1:** `bun run test:coverage` fails with `Session method is not implemented` from the `workerd` runtime. The `v8` coverage provider requires Chrome DevTools Protocol session methods that `workerd` does not support. This is a known limitation of `@cloudflare/vitest-pool-workers` — not a bug introduced by our code. Regular `bun run test` works correctly. Coverage HTML is still generated for the `shared` and `client` pools.

**Coverage exclusions** (see `vitest.config.ts`):
- Build/config files (`vite.config.ts`, `vitest.config.ts`, etc.)
- Three.js canvas components (`Board3D.tsx`, `OrnatePiece.tsx`, `TexturedPiece.tsx`, `WandererLabel.tsx` in `src/client/components/game/`) — WebGL/canvas, untestable in jsdom. `GameOverDialog` and `GameStatus` in the same directory are plain React and are covered.
- D1 migration files
- Generated types (`worker-configuration.d.ts`, `**/*.d.ts`)

---

## Writing worker tests

Worker tests use the `cloudflare:test` module for the `SELF` fetch client and `env` bindings:

```typescript
import { SELF, env } from "cloudflare:test";
import { describe, it, expect, beforeEach } from "vitest";

describe("POST /api/games", () => {
  beforeEach(async () => {
    // Seed required state directly via D1
    await env.DB.prepare(
      "INSERT INTO leaderboard_profiles (user_id, email, display_name) VALUES (?, ?, ?)"
    ).bind("user-123", "test@example.com", "test").run();
  });

  it("returns 401 when unauthenticated", async () => {
    const res = await SELF.fetch("http://example.com/api/games", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ /* ... */ }),
    });
    expect(res.status).toBe(401);
  });
});
```

**Patterns:**
- Use `SELF.fetch(...)` to hit routes through the full middleware stack (session, CSRF)
- Set up D1 state in `beforeEach`; there is no automatic reset between tests — clean up explicitly or use unique IDs
- Use `createSession` + `env.SESSION_SECRET` to mint valid `hs` session cookies
- The `Origin` header must match `APP_URL` to pass CSRF middleware on state-mutating routes — read `new URL(env.APP_URL).origin` at runtime; `.dev.vars` overrides `wrangler.test.toml` during test runs, so hardcoding the production URL will fail locally

---

## Opt-in test suites

Two suites are excluded from the default run and require an environment variable:

| Suite | Env var | Why opt-in |
|---|---|---|
| `tests/shared/game/replay-regression.test.ts` | `RUN_REPLAY=1` | Move sequence is not stable until v0.1 ships |
| `tests/shared/game/perf.test.ts` | `RUN_PERF=1` | Timing-sensitive; meaningless in CI containers |

```bash
RUN_REPLAY=1 bun run test    # Include replay regression
RUN_PERF=1 bun run test      # Include performance benchmarks
```

---

## TDD workflow

### New feature
1. Write failing tests first — define the happy path and error cases
2. Implement minimum code to make tests pass
3. Refactor — improve code while keeping tests green
4. Verify coverage — ensure the new paths are covered

### Bug fix
1. Write a failing test that reproduces the bug
2. Fix the bug — make the test pass
3. Add edge-case tests to prevent regression

### Refactoring
1. Confirm all existing tests pass (baseline)
2. Refactor
3. Tests still pass — behaviour is unchanged
4. No coverage gaps introduced

---

## Test naming conventions

Use descriptive names that read as specifications:

```typescript
// Good
it("returns 401 when session cookie is missing")
it("cascade-deletes game_results rows when profile is deleted")
it("increments site_stats.total_registered_games on success")

// Bad
it("works")
it("test auth")
it("returns error")
```

Group related tests with `describe`:

```typescript
describe("DELETE /api/profile/me", () => {
  it("returns 401 when unauthenticated");
  it("returns 200 and removes the profile row");
  it("cascade-deletes associated game_results rows");
  it("returns 200 even when profile does not exist");
});
```

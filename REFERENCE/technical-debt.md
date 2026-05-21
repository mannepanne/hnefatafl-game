# Technical Debt Tracker

**When to read this:** Planning refactors, reviewing known issues, or documenting accepted shortcuts.

**Related Documents:**
- [CLAUDE.md](./../CLAUDE.md) - Project navigation index
- [testing-strategy.md](./testing-strategy.md) - Testing strategy
- [troubleshooting.md](./troubleshooting.md) - Common issues and solutions

---

Tracks known limitations, shortcuts, and deferred improvements in the codebase.
Items here are accepted risks or pragmatic choices made during development, not bugs.

---

## Active technical debt

### TD-001: No `environment: production` on deploy job
- **Location:** `.github/workflows/ci.yml` — `deploy` job
- **Issue:** Deploy job has no `environment: production` declaration. Missing: GitHub deployment history UI, optional required-reviewer gate, environment-scoped secrets.
- **Why accepted:** No real user data in Phase 1. Required-reviewer gate is irrelevant for a solo maintainer. Benefit materialises when accounts + magic-link tokens land.
- **Risk:** Low — no concrete attack vector or user impact in Phase 1.
- **Future fix:** Add `environment: production` to the deploy job before v0.2 ships (Phase 5).
- **Phase introduced:** Phase 1 (CD setup)

### TD-002: No staging environment
- **Location:** `.github/workflows/ci.yml`
- **Issue:** Every merge to `main` deploys straight to production at `hnefatafl.hultberg.org`. No staging or preview deploys for PRs.
- **Why accepted:** Phase 1 is anonymous-only with no real users. Blast radius near-zero.
- **Risk:** Low now; Medium before v0.2 ships (broken deploy = real users can't sign in).
- **Future fix:** Add a `staging` branch + `*.workers.dev` preview deploy before v0.2 ships.
- **Phase introduced:** Phase 1 (CD setup)

### TD-003: `workflow_dispatch` not enabled
- **Location:** `.github/workflows/ci.yml`
- **Issue:** No "Run workflow" button in GitHub Actions UI. Manual redeploy requires an empty commit (`git commit --allow-empty`) or `bunx wrangler rollback`.
- **Why accepted:** Workarounds are fast; adding `workflow_dispatch` speculatively means designing for a use case that hasn't happened yet (YAGNI).
- **Risk:** Low — workarounds are documented in `environment-setup.md`.
- **Future fix:** Add `workflow_dispatch:` under `on:` when the need arises.
- **Phase introduced:** Phase 1 (CD setup)

### TD-004: No alpha-beta pruning in minimax
- **Location:** `src/shared/game/ai.ts` — `minimax()`
- **Issue:** Minimax uses a fixed-width beam search (top-N move selection per ply) instead of alpha-beta pruning. Deeper search would significantly improve the Jarl difficulty without increasing tree size.
- **Why accepted:** The current beam search produces acceptable Jarl-level play within the 250 ms budget. Alpha-beta is a separate, non-trivial addition; doing it speculatively risks introducing search bugs before the AI quality baseline is validated.
- **Risk:** Low — affects AI strength ceiling only, not correctness. Current difficulty levels meet the spec's targets.
- **Future fix:** Add alpha-beta as an opt-in parameter to `minimax()` for a stronger difficulty tier (e.g. Konungr) post-v1.0.
- **Phase introduced:** Phase 2 (game engine + AI)

### TD-006: Rate-limit bucket is vulnerable to per-IP cap bypass across Cloudflare PoPs
- **Location:** `src/worker/routes/stats.ts` — POST `/api/stats/anonymous-games`
- **Issue:** The counter increment itself is atomic (`db.batch([UPDATE, SELECT])` in D1), but the rate-limit check uses KV, which is eventually consistent (~60 s cross-region). Two concurrent POSTs from the same IP hitting different Cloudflare PoPs can both pass the rate-limit check before either write propagates, allowing the per-IP cap to be exceeded. Additionally, the `CF-Connecting-IP ?? "unknown"` fallback buckets all requests without that header into a single shared key, inflating the hit count for unrelated legitimate requests on the same edge node. The counter is also trivially inflated by proxy pools, as there is no per-session deduplication.
- **Why accepted:** The only consequence is counter inflation — no auth bypass, no data exfiltration. The counter is a vanity stat, not a billing or eligibility signal. A Durable Object rate-limiter would be disproportionate for a Free-plan single-player game.
- **Risk:** Low — impact is a meaningless number being wrong.
- **Future fix:** If the counter is ever surfaced as a credibility signal (marketing copy, leaderboard seed, etc.), replace the KV rate-limit key with a Durable Object. Until then, do not cite the counter in external communications.
- **Phase introduced:** Phase 3 (3D board and gameplay loop); KV→D1 counter migration in Phase 4

### TD-007: No browser history sync in SPA router
- **Location:** `src/client/App.tsx` — `getInitialView()`, `App()`
- **Issue:** `getInitialView()` reads `window.location.pathname` once on mount; view transitions call `setView()` with no `pushState`. Browser back/forward won't navigate between views, and the URL stays `/privacy` after returning to menu.
- **Why accepted:** Spec explicitly rules out `react-router` for v0.1, and the only real views are not deep-linkable by design. The `/privacy` deep link works on initial load, which is sufficient for the cookie consent use-case.
- **Risk:** Low — cosmetic UX limitation; no data loss, no broken functionality.
- **Future fix:** Add `pushState` calls in the view-transition handlers and a `popstate` listener in `App`. Required before leaderboard/profile URLs become shareable in v1.0.
- **Phase introduced:** Phase 3 (3D board and gameplay loop)

### TD-008: No keyboard navigation on the 3D board
- **Location:** `src/client/components/game/Board3D.tsx`
- **Issue:** The board is fully mouse/touch-driven. There is no keyboard interface for selecting pieces or moving them, so users who cannot use a pointer device cannot play.
- **Why accepted:** Phase 3 focus is a working 3D board for the happy path. Keyboard nav on a 3D canvas is non-trivial (requires focus management, virtual cursor, and R3F accessibility hooks). No accessibility requirement for v0.1.
- **Risk:** Low — solo-maintainer, no stated accessibility requirement for launch.
- **Future fix:** Add a keyboard overlay or accessible board view (likely a companion 2D grid rendered in the DOM) before any public marketing that would attract a broader audience.
- **Phase introduced:** Phase 3 (3D board and gameplay loop)

### TD-009: AI runs on the main thread
- **Location:** `src/client/hooks/useGame.ts` — AI `setTimeout` callback
- **Issue:** `getAIMove()` runs synchronously on the main thread inside a `setTimeout`. On Jarl difficulty with the full beam-search tree, this can block the UI thread for ~200–250ms, causing a visible jank frame before the AI move is applied.
- **Why accepted:** A Web Worker would require serialising and deserialising the full game state on every turn, adding complexity disproportionate to the current beam-search depth. The 250ms budget is met for all three difficulty levels on modern hardware.
- **Risk:** Low — visible only at Jarl on slower devices; no correctness impact.
- **Future fix:** Move `getAIMove()` to a Web Worker (using `comlink` or Cloudflare's `useWorker` pattern) before adding harder difficulty tiers that push past the 250ms threshold.
- **Phase introduced:** Phase 3 (3D board and gameplay loop)

### TD-012: No self-service account-deletion UI

- **Location:** `src/worker/routes/profile.ts` — `DELETE /api/profile/me`
- **Issue:** The `DELETE /api/profile/me` endpoint is implemented and hard-deletes the profile with all game results cascading. However, there is no "Delete my account" button in the UI. Users who want account deletion must contact the admin directly.
- **Why accepted:** Account-management UI is Phase 8 scope. The server-side endpoint and cascade-delete FK are fully implemented; the UI gap is minor for a non-commercial hobby project.
- **Risk:** Low — the deletion path exists; it just requires a direct API call or admin action until Phase 8.
- **Future fix:** Phase 8 profile page: add a "Delete account" button that calls `DELETE /api/profile/me`.
- **Phase introduced:** Phase 5 Chunk 3

### TD-016: Magic-link rate-limit counters are non-atomic under concurrent cross-PoP requests

- **Location:** `src/worker/routes/auth.ts` — `POST /api/auth/request-link` rate-limit checks
- **Issue:** The email and IP rate-limit checks read from KV (eventually consistent) then increment — the same read-before-write race as TD-006 on the stats counter. Two concurrent magic-link requests from the same email or IP hitting different Cloudflare PoPs can both pass the limit check before either write propagates, allowing up to 2× the nominal limit per rate-limit window.
- **Why accepted:** The worst-case outcome is a small over-delivery of magic-link emails — annoying but not a security breach. Email quota abuse at this scale is extremely unlikely for a hobby game; a Durable Object rate-limiter would be disproportionate cost and complexity.
- **Risk:** Low — marginal over-delivery of emails only; no auth bypass possible.
- **Future fix:** Replace KV counters with a Durable Object rate-limiter if email-quota abuse is observed.
- **Phase introduced:** Phase 5 Chunk 2

### TD-017: `wrangler.test.toml` duplicates `wrangler.toml` (drift risk)

- **Location:** `wrangler.test.toml`
- **Issue:** The test config is a full copy of `wrangler.toml` with only `EMAIL_PROVIDER` and `SESSION_SECRET` overridden via `[vars]`. Any structural change to `wrangler.toml` (new binding, new compat flag) must be manually mirrored.
- **Why accepted:** `@cloudflare/vitest-pool-workers` requires a wrangler config for the test pool; `extend` or `include` syntax is not supported. Manual mirroring is the only option.
- **Risk:** Low — test drift causes failing tests, not broken production behaviour, and is caught immediately.
- **Future fix:** If the plugin gains a `extends` option, consolidate. Until then, add a diff check to CI that alerts when the two files diverge on anything outside `[vars]`.
- **Phase introduced:** Phase 5 Chunk 2

### TD-018: GET-based magic-link verify is vulnerable to email-scanner prefetch

- **Location:** `src/worker/routes/auth.ts` — `GET /api/auth/verify`
- **Issue:** Some corporate email security gateways and link-preview services prefetch links in emails to check for phishing. If such a scanner fetches `GET /api/auth/verify?token=…` before the user clicks the link, the token is consumed (single-use) and the user's sign-in attempt redirects with `error=invalid`. This is a well-known challenge with GET-based one-time links.
- **Why accepted:** Affects only users behind aggressive corporate email security gateways. Personal users and most B2C email clients do not prefetch links. The retry path (request a new link) is quick.
- **Risk:** Low — affects a small subset of users (enterprise email security); no data leak.
- **Future fix:** Migrate verify to a two-step flow: GET renders a "Click to continue" page, POST consumes the token. This prevents prefetch scanners from consuming the token but adds an extra round-trip.
- **Phase introduced:** Phase 5 Chunk 2

### TD-019: Cookie attributes duplicated across three `setCookie` call sites

- **Location:** `src/worker/routes/auth.ts` — verify and sign-out routes; `src/worker/middleware/session.ts` — sliding-window refresh
- **Issue:** `httpOnly`, `secure`, `sameSite`, `path`, and `maxAge` are specified inline at three separate call sites. If the cookie policy changes (e.g. adding `Partitioned` for CHIPS), all three must be updated consistently.
- **Why accepted:** Minor maintenance risk for a small codebase; the three call sites are close together and easy to grep.
- **Risk:** Low — drift causes subtle session behaviour differences; caught in code review.
- **Future fix:** Extract a `cookieOptions(secure: boolean, maxAge?: number)` helper and use it at all three sites.
- **Phase introduced:** Phase 5 Chunk 2

### TD-020: Raw SQL in `auth.ts` is inconsistent with Drizzle ORM elsewhere

- **Location:** `src/worker/routes/auth.ts`, `src/worker/routes/games.ts`, `src/worker/routes/profile.ts`
- **Issue:** All worker routes use raw `DB.prepare()` SQL while `src/db/schema.ts` defines the schema in Drizzle. The Drizzle client is never instantiated in the worker. This means Drizzle's type-safe query builder, column inference, and relation helpers are unused — queries are stringly-typed.
- **Why accepted:** Workers D1 Drizzle integration was not set up in Phase 4. Adding it mid-phase would require a non-trivial refactor of all routes. Raw SQL is correct and tested; the inconsistency is cosmetic.
- **Risk:** Low — raw SQL is correct; no runtime risk. Schema drift between Drizzle types and raw SQL strings is a future maintenance concern.
- **Future fix:** Instantiate Drizzle client in the Worker (pass `env.DB` at request time) and migrate routes to Drizzle queries. Phase 6 is the natural point — leaderboard queries will benefit most from type safety.
- **Phase introduced:** Phase 5 Chunk 2

### TD-011: `is_admin` placement is unresolved inherited debt

- **Location:** `src/db/schema.ts` — `leaderboard_profiles.is_admin`
- **Issue:** `is_admin` is on the public `leaderboard_profiles` table (inherited from the prototype), where it mixes concerns: public profile data and privileged access control sit in the same row. The prototype carried a Supabase RLS-recursion bug from this pattern (stack overflow when the RLS policy queried the same table). That specific bug cannot happen in a Worker, but the design pressure to split or constrain the column remains. The column has no current Worker consumer — Phase 8 admin panel is the first real caller.
- **Why accepted:** Resolving the placement now (before Phase 5 adds FK relationships and before Phase 8 defines admin UI) risks rework. The correct decision point is when the Phase 5 schema is finalised — at that point the table structure is locked in by FKs and migrations become harder to change.
- **Risk:** Low now; Medium if Phase 8 ships without an explicit decision (silent tech debt baked into the admin surface).
- **Future fix:** The Phase 5 spec must explicitly decide: keep `is_admin` on `leaderboard_profiles`, move it to a separate `admins` table, or add additional constraints (e.g. only settable via a privileged worker endpoint). Do not carry it forward implicitly into Phase 8.
- **Phase introduced:** Phase 4 (D1 schema)

### TD-013: `SELECT *` in `__new_game_results` INSERT during Phase 5 migration

- **Location:** `src/db/migrations/0002_phase5_auth_schema.sql` — `INSERT INTO __new_game_results SELECT * FROM game_results`
- **Issue:** Uses `SELECT *` rather than an explicit column list (inconsistent with the `leaderboard_profiles` rebuild in the same migration which uses named columns). Safe now because `game_results` columns are stable at this point, but a copy-paste footgun for future migrations.
- **Why accepted:** No correctness risk at time of writing; explicit columns would require listing all 8 columns which adds verbosity without benefit right now.
- **Risk:** Low — only a maintenance concern if a future migration copies this pattern and the schema has changed.
- **Future fix:** If `game_results` is rebuilt again in a later migration, use an explicit column list.
- **Phase introduced:** Phase 5 (magic-link auth)


### TD-005: Replay-regression test suite is opt-in, not gating
- **Location:** `tests/shared/game/replay-regression.test.ts`
- **Issue:** The replay-regression suite runs only when `RUN_REPLAY=1` is set. A breaking engine change could pass CI without triggering the replay suite.
- **Why accepted:** The move sequence is not yet stable — Phase 3 and later phases may legitimately change AI output. Promoting to gating now would require updating golden files after every AI tweak, creating friction without value until the game ships.
- **Risk:** Low — the reference-positions suite (`reference-positions.test.ts`) covers all capture and win-condition rules. Replay-regression adds breadth, not depth.
- **Future fix:** Promote to gating once the game ships (v0.1) and the move sequence is stable. Update CI to run with `RUN_REPLAY=1`.
- **Phase introduced:** Phase 2 (game engine + AI)

---

### Example Format: TD-001: Description
- **Location:** `src/path/to/file.ts` - `functionName()`
- **Issue:** Clear description of the limitation or shortcut
- **Why accepted:** Reason for accepting this debt (e.g., runtime constraints, time pressure, lack of alternative)
- **Risk:** Low/Medium/High - Impact assessment
- **Future fix:** Proposed solution when time/resources allow
- **Phase introduced:** Phase number when this was added

---

## Resolved items

### TD-010: No CSRF / Origin check on POST endpoints — resolved Phase 5 Chunk 2
- `src/worker/middleware/csrf.ts` — `csrfMiddleware()` applied to all state-mutating routes via `api.use("*", ...)` in `index.ts`. Returns 403 when `Origin` header is present and doesn't match `APP_URL`. Full test suite in `tests/worker/csrf.test.ts`.

### TD-014: `REFERENCE/environment-setup.md` not updated for Phase 5 secrets and bindings — resolved Phase 5 Chunk 2
- `REFERENCE/environment-setup.md` updated with `SESSION_SECRET`, `SEND_EMAIL` binding, `EMAIL_PROVIDER`/`APP_URL`/`FROM_EMAIL` vars, `.dev.vars` override, Cloudflare Email Sending setup steps, and Resend fallback playbook.

### TD-015: `MIGRATIONS.md` not updated to list `0002_phase5_auth_schema.sql` — resolved Phase 5 Chunk 2
- `src/db/migrations/MIGRATIONS.md` table updated to include `0002_phase5_auth_schema.sql` with description.

---

## Notes

- Items are prefixed TD-NNN for easy reference in code comments and PR reviews
- When adding new debt, include: location, issue description, why accepted, risk level, and proposed future fix
- Review this list at the start of each development phase to see if any items should be addressed
- Low-risk items can remain indefinitely; High-risk items should be addressed within 2-3 phases

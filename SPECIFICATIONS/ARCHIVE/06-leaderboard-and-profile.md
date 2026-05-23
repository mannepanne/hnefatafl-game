# Phase 6: Leaderboard and profile

## Phase overview

**Phase number:** 6
**Phase name:** Leaderboard and profile pages
**Dependencies:** Phase 5 complete — authenticated users exist, `game_results` is being populated.

**Brief description:**
Surfaces the data that Phase 5 has been quietly recording. A leaderboard page shows top players ranked by wins; a profile page shows each user's personal stats, recent game history, and identity controls. Completes the core "play → improve → compare" loop before the visual and admin work of Phases 7–8.

---

## Scope and deliverables

### In scope

**API endpoints (five):**
- [ ] `GET /api/leaderboard` — anonymous, edge-cached 60 s, top-100 public profiles with aggregates
- [ ] `GET /api/profile/me` — authenticated, no cache, current user's aggregates + rank
- [ ] `GET /api/profile/me/recent-games` — authenticated, no cache, last 10 games
- [ ] `GET /api/profile/:displayName` — authenticated viewer, `is_public = 1` filter, 404 if absent/private
- [ ] `PATCH /api/profile/me` — authenticated, updates `display_name` and/or `is_public`

**Frontend pages (two):**
- [ ] `LeaderboardPage.tsx` — flat top-100 table, rank + display_name + W/L + best difficulty + best time; no side/difficulty filters (deferred — see out of scope)
- [ ] `ProfilePage.tsx` — all seven sections from the prototype (see "Profile page sections" below)

**Profile page sections (enumerate explicitly):**
- [ ] "Signed in as" header — shows the user's email address
- [ ] Mastery bars — per-difficulty (Thrall / Karl / Jarl) W/L bars split by attacker vs defender colour; footer shows best time and highest difficulty conquered
- [ ] Win Rate donut — filterable by difficulty (All / Thrall / Karl / Jarl) and side (Both / Attacking / Defending); SVG donut with percentage in centre
- [ ] Recent Games list — latest 10 games; each row shows W/L badge, difficulty icon, side played, duration, relative timestamp
- [ ] Identity editor — display name input (max 30 chars), "Show on public leaderboard" toggle with copy, Save button; 409 surfaced clearly on name collision
- [ ] Privacy notice — explains data stored, links to `/privacy`
- [ ] Admin Panel stub — conditional button rendered only when `is_admin = 1`; links to `/admin` (the route ships in Phase 8; the link ships here)
- [ ] Sign Out — calls `DELETE /api/auth/sign-out` and navigates to home

**Default display name change:**
- [ ] Auth flow: generate `viking_<6-hex-chars>` (e.g. `viking_a3f9b2`) on first sign-in instead of deriving from email local-part
- [ ] Migration 0003: backfill all existing `leaderboard_profiles` rows to `viking_<randomblob>` format (pre-launch only, no real users yet)

**Data fetching:**
- [ ] React Query for leaderboard and profile data (faithful-port default; see open question below)

**Navigation:**
- [ ] Leaderboard nav link — always visible (anonymous access)
- [ ] Profile nav link — visible only when signed in

**Opt-in surface:**
- [ ] Identity editor toggle is the primary `is_public` opt-in surface
- [ ] When `is_public` is toggled on, show a preview nudge: "This display name will be visible to everyone — looks good?" (inline, above the Save button)

**Tests:**
- [ ] Worker pool: `tests/worker/leaderboard.test.ts` — GET /api/leaderboard (anonymous, public-only filter, ordering, empty state, edge-cache header)
- [ ] Worker pool: `tests/worker/profile.test.ts` — GET/PATCH /api/profile/me, GET /api/profile/me/recent-games, GET /api/profile/:displayName (auth, 404, 409, is_public filter)
- [ ] Client pool: `tests/client/components/LeaderboardPage.test.tsx` — loading state, empty state, populated table
- [ ] Client pool: `tests/client/components/ProfilePage.test.tsx` — all seven sections, zero-game state, pending save

**Documentation:**
- [ ] This spec archived to `SPECIFICATIONS/ARCHIVE/` on merge
- [ ] ADR for leaderboard filter deferral (records the deliberate choice to omit side/difficulty filters)

### Out of scope

- Side/difficulty filters on `GET /api/leaderboard` — deferred, see ADR (Phase 6.1 or v1.x)
- Public username pages accessible without a signed-in account (viewer must be authenticated to use `/api/profile/:displayName`)
- Following / friends
- Leaderboard pagination beyond top 100
- Real-time updates (polling / SSE / WebSocket)
- Admin panel functionality (Phase 8 builds the panel; Phase 6 ships only the conditional link)
- Donut chart filter-row UX improvements (donut ships with filters per prototype; the filters themselves are already in scope — this note is for future animation/polish)

### Acceptance criteria

- [ ] `GET /api/leaderboard` returns only `is_public = 1` profiles, ordered wins DESC then `display_name` ASC on ties; returns `Cache-Control: public, max-age=60` header
- [ ] Leaderboard is reachable by unauthenticated browser visitors
- [ ] `GET /api/profile/me` returns 401 with no session cookie present
- [ ] `PATCH /api/profile/me` returns 409 when `display_name` is already taken by another user
- [ ] `GET /api/profile/:displayName` returns 404 for private profiles and for non-existent display names (same response — no oracle for enumeration)
- [ ] Profile page renders all seven sections; Mastery and Win Rate sections do not appear when the user has zero games
- [ ] Recent Games shows "No games yet" copy when the user has zero games
- [ ] New sign-ins receive a `viking_<6-hex-chars>` display name by default
- [ ] Existing test-account display names backfilled by migration 0003
- [ ] All tests passing, 95%+ coverage on new paths, type checking passes

---

## Technical approach

### Middleware routing

The edge-cache claim on `/api/leaderboard` requires routing it outside `sessionMiddleware`. `sessionMiddleware` issues a `Set-Cookie` on refresh, and Cloudflare will not cache responses carrying `Set-Cookie`. Explicit per-endpoint routing decision:

| Route | Middleware | Auth | Cache |
|---|---|---|---|
| `GET /api/leaderboard` | none | anonymous | `Cache-Control: public, max-age=60` |
| `GET /api/profile/:displayName` | `sessionMiddleware` | required, 401 | no cache |
| `GET /api/profile/me` | `sessionMiddleware` | required, 401 | no cache |
| `GET /api/profile/me/recent-games` | `sessionMiddleware` | required, 401 | no cache |
| `PATCH /api/profile/me` | `sessionMiddleware` + CSRF | required, 401 | no cache |

### Aggregation strategy

Phase 5 explicitly committed to query-time aggregation via `GROUP BY` on `game_results` (no denormalised counters). This is the correct approach at Phase 6 scale. Every aggregate endpoint runs one SQL query against `game_results`. The 60 s edge cache on the leaderboard route absorbs the only high-frequency unauthed read.

### API response shapes

**`GET /api/leaderboard`**
```json
{
  "rows": [
    {
      "rank": 1,
      "userId": "user_abc123",
      "displayName": "viking_a3f9b2",
      "totalWins": 42,
      "totalLosses": 18,
      "bestDifficulty": "jarl",
      "bestTimeSec": 183
    }
  ]
}
```

**`GET /api/profile/me`**
```json
{
  "userId": "user_abc123",
  "displayName": "viking_a3f9b2",
  "email": "user@example.com",
  "isPublic": true,
  "isAdmin": false,
  "rank": 7,
  "bestTimeSec": 183,
  "bestDifficulty": "jarl",
  "stats": {
    "total":  { "wins": 60, "losses": 30, "attackerWins": 30, "attackerLosses": 15, "defenderWins": 30, "defenderLosses": 15 },
    "thrall": { "wins": 30, "losses": 10, "attackerWins": 15, "attackerLosses": 5,  "defenderWins": 15, "defenderLosses": 5 },
    "karl":   { "wins": 20, "losses": 12, "attackerWins": 10, "attackerLosses": 6,  "defenderWins": 10, "defenderLosses": 6 },
    "jarl":   { "wins": 10, "losses":  8, "attackerWins": 5,  "attackerLosses": 4,  "defenderWins":  5, "defenderLosses": 4 }
  }
}
```

`rank` is computed as `COUNT(*) + 1` of public profiles with more wins than the current user. Returns `null` if `is_public = false` (user is not on the leaderboard).

`bestDifficulty` = highest difficulty at which the user has ≥ 1 win (jarl > karl > thrall), or `null` if no wins.

Zero-game state: all counts are `0`, `bestTimeSec` and `bestDifficulty` are `null`, `rank` is `null`.

**`GET /api/profile/me/recent-games`**
```json
{
  "games": [
    {
      "id": "game_xyz",
      "won": true,
      "playerSide": "attackers",
      "difficulty": "karl",
      "durationSeconds": 340,
      "moveCount": 45,
      "playedAt": "2026-05-22T10:00:00.000Z"
    }
  ]
}
```

**`GET /api/profile/:displayName`**
Same shape as `/api/profile/me` minus `email` and `isAdmin`. Omit `rank` (viewer does not need it). Returns 404 if the profile does not exist or `is_public = 0` — same 404 for both cases to prevent display-name enumeration.

**`PATCH /api/profile/me`**
Request body: `{ "displayName"?: string, "isPublic"?: boolean }` (either field or both).
- `200` — updated profile (same shape as GET /api/profile/me)
- `400` — validation error (name too short/long/invalid chars)
- `401` — no session
- `409` — display name already taken

### Display name default — `viking_<6-hex-chars>`

On first sign-in, `src/worker/routes/auth.ts` generates:
```typescript
const bytes = crypto.getRandomValues(new Uint8Array(3));
const suffix = Array.from(bytes).map(b => b.toString(16).padStart(2, '0')).join('');
let displayName = `viking_${suffix}`;
```

The existing collision-retry loop (suffixing `_2`, `_3`) handles the astronomically unlikely case of a collision with an existing viking name. The retry logic is unchanged structurally; only the seed value changes.

Validation rule for user-supplied names: `PATCH /api/profile/me` accepts `display_name` matching `/^[a-zA-Z0-9_-]{1,30}$/`. The D1 schema's UNIQUE index enforces uniqueness; the CHECK constraint enforces length 1–32. The API further restricts to 30 chars and the `[a-zA-Z0-9_-]` character set to keep display names URL-safe (needed for `/api/profile/:displayName` lookups). Return 400 with `{ error: "invalid_display_name" }` on violation.

### Database schema changes

**Migration 0003** (`src/db/migrations/0003_phase6_leaderboard.sql`):

```sql
-- Add composite index to support per-user aggregate queries
CREATE INDEX IF NOT EXISTS idx_game_results_user_won
  ON game_results (user_id, won);

-- Backfill display names to viking_<6-hex> format
-- Pre-launch only: no real users, safe to overwrite all rows.
-- randomblob(3) returns 3 random bytes; hex() encodes to 6 hex chars.
UPDATE leaderboard_profiles
  SET display_name = 'viking_' || lower(hex(randomblob(3)));
```

Note: if two rows happen to collide on the random suffix, the UPDATE will fail on the UNIQUE constraint. Re-run after the unlikely collision resolves itself (or run interactively with a loop). In practice with < 10 test rows and 16.7 M possibilities this will not happen.

### Key files and components

**New files:**
```
src/worker/routes/leaderboard.ts   — GET /api/leaderboard
src/worker/routes/profile.ts       — existing file; add GET /me, GET /me/recent-games,
                                     GET /:displayName, PATCH /me
src/client/pages/LeaderboardPage.tsx
src/client/pages/ProfilePage.tsx
src/client/hooks/useLeaderboard.ts — React Query hooks for leaderboard + profile data
src/db/migrations/0003_phase6_leaderboard.sql
tests/worker/leaderboard.test.ts
tests/worker/profile.test.ts       — expand existing file
tests/client/components/LeaderboardPage.test.tsx
tests/client/components/ProfilePage.test.tsx
```

**Files to modify:**
```
src/worker/index.ts               — register leaderboard route; route /api/leaderboard
                                    OUTSIDE sessionMiddleware
src/worker/routes/auth.ts         — change display name default from email-local-part
                                    to viking_<6-hex-chars>
src/client/App.tsx                — add LeaderboardPage and ProfilePage routes
src/client/components/Nav.tsx     — add Leaderboard nav link (always) + Profile link
                                    (signed-in only)
```

### Open question: React Query vs SWR

Default: **React Query** (faithful port; consistent with prototype).

Switch to SWR if: (a) bundle size delta exceeds 5 KB after tree-shaking measurement, AND (b) no Phase 7+ use case requires React Query's mutation/invalidation features. Decision rubric: measure after initial implementation; file an ADR only if switching.

---

## Testing strategy

### Coverage targets

- Lines / functions / statements: 95%+
- Branches: 90%+

### Worker pool tests (`tests/worker/`)

**`leaderboard.test.ts`**
- [ ] Returns 200 with empty `rows` array when no public profiles exist
- [ ] Returns only `is_public = 1` profiles (private profiles excluded)
- [ ] Returns profiles ordered by `totalWins DESC`, then `displayName ASC` on ties
- [ ] Returns at most 100 rows
- [ ] Response includes `Cache-Control: public, max-age=60` header
- [ ] No session cookie required (anonymous access works)

**`profile.test.ts`** (expand existing)
- [ ] `GET /api/profile/me` — 401 when unauthenticated
- [ ] `GET /api/profile/me` — 200 with zero-game state (all counts 0, bestDifficulty null, rank null)
- [ ] `GET /api/profile/me` — stats aggregate correctly from game_results
- [ ] `GET /api/profile/me` — rank computed correctly (counts public profiles with more wins)
- [ ] `GET /api/profile/me/recent-games` — 401 when unauthenticated
- [ ] `GET /api/profile/me/recent-games` — returns latest 10 in reverse chronological order
- [ ] `PATCH /api/profile/me` — 401 when unauthenticated
- [ ] `PATCH /api/profile/me` — 200 on valid display_name update
- [ ] `PATCH /api/profile/me` — 409 on display_name collision
- [ ] `PATCH /api/profile/me` — 400 on invalid chars / length
- [ ] `PATCH /api/profile/me` — 200 on is_public toggle
- [ ] `GET /api/profile/:displayName` — 401 when viewer not authenticated
- [ ] `GET /api/profile/:displayName` — 404 when display_name does not exist
- [ ] `GET /api/profile/:displayName` — 404 when profile exists but `is_public = 0`
- [ ] `GET /api/profile/:displayName` — 200 when profile exists and `is_public = 1`

### Client pool tests (`tests/client/`)

**`LeaderboardPage.test.tsx`**
- [ ] Renders loading state
- [ ] Renders empty state when `rows` is empty
- [ ] Renders rank, display name, W/L, best difficulty, best time for each row
- [ ] "Manage visibility" hint renders only when user is signed in

**`ProfilePage.test.tsx`**
- [ ] All seven sections render for a user with game history
- [ ] Mastery and Win Rate sections do not render when stats are all-zero
- [ ] Recent Games shows empty-state copy when game list is empty
- [ ] Save button disabled when no changes made
- [ ] Save button shows "Saving…" while PATCH is in flight
- [ ] Admin Panel button renders only when `isAdmin = true`

### Manual testing checklist

- [ ] New sign-in receives a `viking_<6-hex>` display name
- [ ] Profile page loads: all seven sections visible with game history
- [ ] Profile page loads: zero-game state (Mastery and Win Rate hidden, Recent Games empty state)
- [ ] Leaderboard loads anonymously (no session cookie) and shows public profiles only
- [ ] Toggle `is_public` on → profile appears on leaderboard within 60 s (edge cache TTL)
- [ ] Toggle `is_public` off → profile disappears from leaderboard within 60 s
- [ ] Edit display name → collision with existing name shows clear 409 error
- [ ] Edit display name → leaderboard updates within 60 s (stale entry expires)
- [ ] `GET /api/profile/:displayName` returns 404 for a private profile via curl
- [ ] Admin Panel button visible when `is_admin = 1` in D1; hidden otherwise
- [ ] Sign Out clears session cookie and returns to home

---

## Pre-commit checklist

- [ ] On feature branch (not main)
- [ ] `bun run test` — all tests passing
- [ ] `bun run typecheck` — zero errors
- [ ] `bun run build` — clean build
- [ ] Migration 0003 applied locally (`bunx wrangler d1 migrations apply DB --local`)
- [ ] Manual checklist above completed
- [ ] No `console.log` or debug code
- [ ] No secrets in code
- [ ] New debt filed as GitHub issue with `technical-debt` label if introduced
- [ ] ADR filed for leaderboard filter deferral

---

## PR workflow

### Branch naming
```
feature/phase-6-leaderboard-profile
```

### Chunking suggestion

Phase 6 can ship in two chunks or one, depending on confidence:

**Chunk A (API + data layer):**
- Migration 0003 (index + backfill)
- All five API endpoints
- Auth flow change (viking_ default)
- Worker tests

**Chunk B (frontend):**
- LeaderboardPage.tsx
- ProfilePage.tsx (all seven sections)
- Navigation updates
- Client pool tests

One-chunk delivery is also reasonable given Phase 6 is pure additive work (no existing routes change behaviour).

### Review requirements

Use `/review-pr-team` for the data-layer chunk (migration + aggregation queries). Use `/review-pr` for the frontend chunk.

### Deployment steps

1. `bunx wrangler d1 migrations apply DB --remote` — apply migration 0003 to production D1
2. `bun run deploy` — deploy the Worker + static assets
3. Smoke test: `curl https://hnefatafl.hultberg.org/api/leaderboard` returns 200 with `Cache-Control` header
4. Sign in via magic link, play a game, verify stats appear on the profile page
5. Toggle `is_public` on, verify profile appears on the leaderboard

---

## Edge cases and considerations

### is_public defaults to false — leaderboard starts empty

New users default to private. On day one of Phase 6, the leaderboard will be empty until users opt in via the identity editor toggle. The leaderboard empty-state copy ("No one has joined the leaderboard yet — be the first to claim your place in history!") handles this gracefully. The profile page's identity editor is the sole opt-in surface; it is prominent and clearly explained.

### Rank when is_public = false

`/api/profile/me` returns `rank: null` when the user has not opted in. The profile page should show "—" or "not ranked" in place of a number. Do not fabricate a hypothetical rank.

### Display name cache staleness on rename

The leaderboard edge cache has a 60 s TTL. When a user renames, their old display name remains visible on the leaderboard for up to 60 s. This is acceptable at this scale; document it as a known behaviour, not a bug.

### is_public toggle cache staleness

Same as above: up to 60 s after opting out, the profile may still appear on the cached leaderboard response. Acceptable; noted in the privacy panel copy.

### Username enumeration via /api/profile/:displayName

The endpoint returns 404 for both non-existent and private profiles (no distinguishing between the two). This prevents confirming whether a given display name is registered.

### viking_ collision on backfill migration

Extremely unlikely (1-in-16M per pair), but if it happens the UPDATE will abort with a UNIQUE constraint error. Re-run the migration; it will only re-backfill rows that have not yet been changed (add `WHERE display_name NOT LIKE 'viking_%'` if needed on re-run).

---

## Technical debt

**TD-020: Leaderboard side/difficulty filters deferred**
- **Location:** `GET /api/leaderboard` — filter params not implemented
- **Issue:** project-outline.md lists side/difficulty filters as a v1.0 leaderboard feature; Phase 6 ships a flat top-100 list
- **Why accepted:** faithful-port principle; prototype has no filters; filter cardinality would fragment the edge cache; per-user filtered stats are already available on the profile page
- **Risk:** Low — the deferral is deliberate and documented; filters can be added in v1.x without a breaking API change
- **Future fix:** implement `?side=...&difficulty=...` query params with separate cache keys; file ADR before implementing

---

## Prototype references

- [`LeaderboardPage.tsx`](./ORIGINAL_IDEA/ClaudeShipSource/src/pages/LeaderboardPage.tsx)
- [`ProfilePage.tsx`](./ORIGINAL_IDEA/ClaudeShipSource/src/pages/ProfilePage.tsx)
- [`useLeaderboard.ts`](./ORIGINAL_IDEA/ClaudeShipSource/src/hooks/useLeaderboard.ts)
- [`spec-frontend-pages.md`](./ORIGINAL_IDEA/ClaudeShipSource/spec-frontend-pages.md)

## Related documentation

- [Root CLAUDE.md](../CLAUDE.md) — project navigation
- [Master specification](./ORIGINAL_IDEA/project-outline.md) — original vision
- [Phase 5 (archived)](./ARCHIVE/05-magic-link-auth.md) — previous phase
- [testing-strategy.md](../REFERENCE/testing-strategy.md) — testing approach
- [GitHub Issues (`technical-debt` label)](https://github.com/mannepanne/hnefatafl-game/issues?q=label%3Atechnical-debt) — debt tracker

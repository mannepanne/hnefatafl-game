# Phase 8: Admin panel + contact form

## Phase overview

**Phase number:** 8
**Phase name:** Admin panel + contact form
**Dependencies:** Phases 1–7 complete.

**Brief description:**
Delivers the two remaining server-privileged surfaces from the prototype — a user-management admin panel and a Turnstile-protected contact form — then does the final v1.0 polish sweep: privacy page finalised, placeholder stubs removed, README updated, feature-parity confirmed against the prototype. **v1.0.0 ships at the end of this phase.**

---

## Scope and deliverables

### In scope

**Database migration**
- [ ] `src/db/migrations/0004_phase8_admin.sql` — adds `is_banned INTEGER NOT NULL DEFAULT 0` column to `leaderboard_profiles`, with a check constraint `is_banned IN (0, 1)`
- [ ] `src/db/schema.ts` — `isBanned` field added to `leaderboardProfiles` table definition

**Admin back-end**
- [ ] `src/worker/middleware/admin.ts` — `requireAdmin` middleware: requires authenticated session + `is_admin = 1` on the user's profile row; returns 403 with `{ error: 'forbidden' }` otherwise; performs a single D1 lookup per request
- [ ] `src/worker/routes/admin.ts` — all routes gated by `requireAdmin`:
  - `GET /api/admin/stats` — returns `{ totalUsers, totalGames, recentSignups }` where `recentSignups` is the count of profiles created in the last 30 days; all values from COUNT queries on existing tables, no schema changes needed
  - `GET /api/admin/users` — list all users; each record includes `userId`, `email`, `displayName`, `isPublic`, `isAdmin`, `isBanned`, `createdAt`, and a `gameCount` derived from a JOIN on `game_results`; supports optional `?search=` query param filtering by email or display name (case-insensitive LIKE); sorted by `createdAt DESC`; no pagination (expected user count too small to warrant it)
  - `GET /api/admin/users/:id/export` — returns a single user's data as JSON: profile fields + array of game results; sets `Content-Disposition: attachment; filename="user-{displayName}.json"`
  - `PATCH /api/admin/users/:id` — updates any subset of `{ displayName, isPublic, isBanned }`; cannot modify `isAdmin` via API (bootstrap-only); cannot target self (returns 400 to prevent accidental self-lock-out or self-ban)
  - `DELETE /api/admin/users/:id` — hard-deletes the profile row (cascades to `game_results`); cannot delete self; cannot delete another admin
- [ ] `src/worker/index.ts` — mount admin routes on the `api` subrouter (with session + CSRF middleware); admin routes live under `/api/admin/*`

**Admin front-end**
- [ ] `src/client/pages/AdminPage.tsx` — ported and adapted from the prototype; key changes vs prototype:
  - Stats summary section at the top: total users, total games, sign-ups in the last 30 days (fetched from `GET /api/admin/stats`)
  - No TextureManager section
  - Shows `isBanned` status badge; ban/unban action button
  - Export button downloads per-user JSON (calls `GET /api/admin/users/:id/export`)
  - No Supabase calls — uses `fetch` against `/api/admin/*`
  - Smoke test: component mounts without error
- [ ] `src/client/state/appView.ts` — add `/admin` to `VIEW_TO_PATH` and `PATH_TO_VIEW` so the admin page is directly addressable
- [ ] `src/client/App.tsx` — replace the `isPlaceholderView` branch for `'admin'` with `<AdminPage onBack={() => navigate('menu')} />`

**Ban enforcement**
- [ ] `src/worker/routes/auth.ts` — at the magic-link verify step, after the token is validated, look up the user's profile; if `is_banned = 1`, return 403 with `{ error: 'account_banned' }` and a human-readable message; do not create a session
- [ ] Existing sessions for banned users are **not** actively revoked (they expire naturally at their 90-day TTL, or the user can sign out manually)

**Admin bootstrap documentation**
- [ ] `REFERENCE/environment-setup.md` — document how Magnus grants himself admin access: `wrangler d1 execute hnefatafl-db --remote --command "UPDATE leaderboard_profiles SET is_admin = 1 WHERE email = 'magnus.hultberg@gmail.com'"`; run once after initial deployment; confirm with a SELECT before running

**Contact back-end**
- [ ] `src/worker/email/emailer.ts` — extend `Emailer` interface with `sendContactNotification(fromEmail: string, message: string): Promise<void>`
- [ ] `src/worker/email/cloudflare-emailer.ts` — implement `sendContactNotification`; recipient is `env.CONTACT_RECIPIENT_EMAIL`; subject: `"Hnefatafl contact — {fromEmail}"`; body includes sender email and message verbatim; sets `Reply-To: {fromEmail}` header so Magnus can reply directly from his inbox
- [ ] `src/worker/email/dev-emailer.ts` — implement `sendContactNotification`; logs to console (no real email in dev)
- [ ] `src/worker/routes/contact.ts` — `POST /api/contact`:
  1. Parse `{ email, message, turnstileToken }` from JSON body; return 400 if any field is missing or empty
  2. Validate Turnstile token server-side against `https://challenges.cloudflare.com/turnstile/v0/siteverify` using `env.TURNSTILE_SECRET_KEY`; return 400 if invalid
  3. Check KV rate limit: key `contact_rl:{CF-Connecting-IP}`, value = call count as a string, TTL = 3600s; return 429 if count ≥ 3; increment and store on each allowed request (fixed-window, simple non-atomic — acceptable for a contact form)
  4. Send notification via `Emailer.sendContactNotification`
  5. Return 200 `{ ok: true }`
- [ ] `src/worker/index.ts` — mount contact route **outside** the `api` subrouter, before CSRF middleware is applied; the route is registered directly on `app` at `POST /api/contact`; Turnstile server-side validation is the sole anti-abuse mechanism for this endpoint (no session, no CSRF token required from anonymous visitors)
- [ ] `wrangler.toml` — add `CONTACT_RECIPIENT_EMAIL = "magnus.hultberg@gmail.com"` as a non-secret plain var (email is not sensitive; trade-off: it appears in git history, which is acceptable)
- [ ] `REFERENCE/environment-setup.md` — document `TURNSTILE_SECRET_KEY` as a required Worker secret (`wrangler secret put TURNSTILE_SECRET_KEY`); document `VITE_TURNSTILE_SITE_KEY` as a **build-time** env var — add it to `.dev.vars` for local dev and to the Cloudflare Workers build environment variables in the dashboard for production (it must not go in `wrangler.toml [vars]`, which only injects values into the Worker runtime, not the Vite build); document Turnstile site key rotation policy (default: only if compromised); note that both values are obtained from the Cloudflare dashboard under "Turnstile"

**Contact front-end**
- [ ] `src/client/pages/ContactPage.tsx` — ported and adapted from the prototype:
  - Copy uses first-person: "I'll get back to you as soon as I can"
  - If the user is signed in, pre-fill the email field with their account email (fetched from `/api/profile/me` or passed via props from App.tsx)
  - Turnstile widget (same integration pattern as prototype)
  - On success, show confirmation view with a "Back to menu" button
  - No Supabase calls — uses `fetch` against `/api/contact`
  - Smoke test: component mounts without error
- [ ] `src/client/state/appView.ts` — add `/contact` to `VIEW_TO_PATH` and `PATH_TO_VIEW`
- [ ] `src/client/App.tsx` — replace `isPlaceholderView` branch for `'contact'` with `<ContactPage>` (pass current user email if signed in); add `onShowContact={() => navigate('contact')}` prop to `MenuPage`
- [ ] `src/client/pages/MenuPage.tsx` — add a Contact link, visible to all users; placement: below the existing navigation links, styled consistently with the Privacy link

**v1.0 polish**
- [ ] `src/client/pages/PrivacyPage.tsx` — finalise wording; must cover: (1) what data is collected (email, display name, game results), (2) why (auth + leaderboard), (3) cookie: one session cookie (`hs`) and `localStorage` for piece style preference, (4) contact form: sender email used only to reply, not stored in DB, (5) how to request account deletion (use the contact form), (6) Cloudflare Turnstile used on the contact form; remove any placeholder text; written in first-person singular voice consistent with the contact form copy ("I collect…", "I use your email…"); review against the actual implementation to confirm every data-handling claim is accurate before shipping
- [ ] `src/client/pages/PlaceholderPage.tsx` — delete this file; remove all references from `App.tsx` and `appView.ts` (`isPlaceholderView`, `PLACEHOLDER_VIEWS`)
- [ ] `README.md` — final pass: ensure it accurately describes the live game, the stack, and how to run it locally; remove any "coming soon" or WIP language
- [ ] Feature-parity sweep: walk every prototype page and confirm an equivalent exists in the new stack; document any intentional divergences; see checklist in acceptance criteria below
- [ ] Tag `v1.0.0` after Magnus plays at least one full game on each difficulty

**Tests**
- [ ] `requireAdmin` middleware: returns 403 when unauthenticated, 403 when authenticated but not admin, passes when authenticated and admin
- [ ] `POST /api/contact`: validates required fields, validates Turnstile, enforces rate limit (3/hour), calls emailer, returns 200
- [ ] `GET /api/admin/stats`: returns correct totals
- [ ] `GET /api/admin/users`: returns user list with game count; search filters correctly
- [ ] `GET /api/admin/users/:id/export`: returns correct JSON with game results
- [ ] `PATCH /api/admin/users/:id`: updates allowed fields; rejects self-patch (including self-ban); rejects isAdmin field
- [ ] `DELETE /api/admin/users/:id`: hard-deletes; rejects self-delete; rejects admin-delete
- [ ] Auth verify: returns 403 if user is banned
- [ ] `sendContactNotification` contract test: added to the existing emailer contract test suite for both providers
- [ ] `AdminPage.tsx` smoke test
- [ ] `ContactPage.tsx` smoke test

---

## Out of scope

- **TextureManager / R2 texture upload** — textures remain bundled in `public/textures/` via the `[assets]` binding. No runtime upload UI. If a texture set update is ever needed, it goes through a normal PR + deploy. The Phase 7 spec deferred this to Phase 8 but, for a solo project where a deploy takes 30 seconds, the "no redeploy" benefit does not justify the added infrastructure.
- **CSV export** — per-user JSON matches the prototype and covers the GDPR deletion-request use case; bulk CSV adds no practical value at expected user volumes.
- **Active session revocation on ban** — a 90-day cookie TTL is the effective timeout; active revocation would require a KV revocation list on every authenticated request.
- **Admin flag grantable via UI** — `is_admin` is set by direct SQL only; no API endpoint to promote a user to admin.
- **Multiple admins** — Magnus only.
- **Soft-delete / restore** — hard delete is final.
- **Activity log / audit trail.**
- **Admin 2FA** — single-trusted-contributor threat model per the project's PR-review ADR.
- **Turnstile on sign-in** — sign-in already has magic-link as the bot barrier; adding Turnstile there is out of scope.

---

## Technical approach

### Database migration

Drizzle does not auto-generate migrations in this project — SQL files are written manually and applied with `wrangler d1 migrations apply`. The new migration file should include:

```sql
ALTER TABLE leaderboard_profiles ADD COLUMN is_banned INTEGER NOT NULL DEFAULT 0
  CHECK (is_banned IN (0, 1));
```

Update `src/db/schema.ts` to add `isBanned` alongside the existing `isAdmin` field.

### Admin middleware

`requireAdmin` is a Hono middleware that:
1. Reads `c.var.user` (set by the existing `sessionMiddleware`).
2. If null, returns 403.
3. Queries D1: `SELECT is_admin FROM leaderboard_profiles WHERE user_id = ?`.
4. If no row or `is_admin = 0`, returns 403.
5. Attaches the full profile to context as `c.var.adminProfile` for use in route handlers (avoids a second DB round-trip).

Mount order in `index.ts`: admin routes are registered on the `api` subrouter after `sessionMiddleware` and `csrfMiddleware` are already applied. The contact route is mounted **before** the `api` subrouter (directly on `app`), so it is not subject to CSRF middleware.

### Turnstile integration

Client-side: the Turnstile widget is rendered imperatively via the `window.turnstile.render()` API (same pattern as the prototype's `ContactPage.tsx`). The site key is read from `import.meta.env.VITE_TURNSTILE_SITE_KEY`, which Vite bakes into the client bundle at build time. It must be present in the host environment when `vite build` runs — `.dev.vars` locally, the Cloudflare build env var in the dashboard for production deploys. Do not put it in `wrangler.toml [vars]` (that is Worker runtime-only, not visible to Vite).

Server-side validation in the contact route:
```
POST https://challenges.cloudflare.com/turnstile/v0/siteverify
  secret=<TURNSTILE_SECRET_KEY>
  response=<token from client>
  remoteip=<CF-Connecting-IP>
```
If `success !== true`, return 400 `{ error: 'captcha_failed' }`.

### KV rate limiting

KV namespace: the existing `KV` binding (used by magic-link tokens).

Key format: `contact_rl:{ip}` where `ip` is `request.headers.get('CF-Connecting-IP') ?? 'unknown'`.

Algorithm (fixed window, non-atomic — acceptable for low-volume contact form):
1. `const raw = await env.KV.get(key)` — null if first request in window.
2. `const count = raw ? parseInt(raw, 10) : 0`.
3. If `count >= 3`, return 429 `{ error: 'rate_limited' }`.
4. `await env.KV.put(key, String(count + 1), { expirationTtl: 3600 })`.

### Emailer extension

Add to the `Emailer` interface in `emailer.ts`:
```typescript
sendContactNotification(fromEmail: string, message: string): Promise<void>;
```

Both `CloudflareEmailer` and `DevEmailer` must implement this. The contract test (wherever it currently lives) must be updated to include a call to `sendContactNotification` and assert it does not throw.

### URL addressability

Add to `VIEW_TO_PATH`:
```
contact: '/contact',
admin: '/admin',
```

And to `PATH_TO_VIEW`:
```
'/contact': 'contact',
'/admin': 'admin',
```

The `/admin` URL is not secret — the page itself gates access by checking the `is_admin` flag on load and showing "Access denied" to non-admins, exactly as the prototype does.

### Signed-in user email pre-fill

`App.tsx` already fetches the current user's profile for other purposes (profile page). Pass `currentUser?.email` as an optional prop to `ContactPage`. If provided, initialise the email field state with it and make the field read-only (user can still clear it if they want to send from a different address — keep it editable).

---

## Acceptance criteria

### Admin panel
- [ ] Visiting `/admin` while not signed in shows "Access denied"
- [ ] Visiting `/admin` while signed in as a non-admin shows "Access denied" (does not redirect — matches prototype behaviour)
- [ ] Magnus (is_admin = 1) sees the full user list at `/admin`
- [ ] Search filters by name and email in real time
- [ ] Export button downloads a JSON file containing profile + game results for that user
- [ ] Rename updates display name; changes reflected immediately on refresh
- [ ] Toggle visibility flips `is_public`; changes reflected immediately
- [ ] Ban marks the user as banned; they cannot subsequently complete a new sign-in; banned users remain visible on the leaderboard (hard-delete is the removal mechanism)
- [ ] Admin cannot ban themselves (PATCH returns 400 if target is the requesting admin)
- [ ] Unban removes the ban
- [ ] Delete with confirmation hard-deletes the user; they disappear from the list
- [ ] Admin cannot delete themselves or another admin via the UI
- [ ] Direct SQL bootstrap (`UPDATE leaderboard_profiles SET is_admin = 1 …`) is documented in `environment-setup.md`

### Contact form
- [ ] Contact link appears on the menu page and navigates to `/contact`
- [ ] Turnstile widget renders; submit button disabled until CAPTCHA is solved
- [ ] If the Turnstile widget fails to load (script blocked, offline, Cloudflare outage), the submit button remains disabled and a brief message is shown ("Verification unavailable — please try again later")
- [ ] Submitting with empty email or message shows an inline error (button stays disabled)
- [ ] Successful submission shows confirmation view: "Message sent — I'll get back to you as soon as I can"
- [ ] Fourth submission from the same IP within an hour is rejected with a clear message
- [ ] Signed-in user's email address is pre-filled in the email field
- [ ] Magnus receives an email in his inbox for each submission

### Feature-parity sweep (v1.0)
Walk through each prototype page and confirm an equivalent exists:

| Prototype page | Equivalent in this project | Notes |
|---|---|---|
| Menu / home | `MenuPage.tsx` | ✓ |
| Game board | `GamePage.tsx` | ✓ |
| Rules / how to play | `RulesPage.tsx` | ✓ |
| Sign in | `SignInPage.tsx` + `VerifyPage.tsx` | ✓ |
| Leaderboard | `LeaderboardPage.tsx` | ✓ |
| Profile | `ProfilePage.tsx` | ✓ |
| Privacy | `PrivacyPage.tsx` | needs final wording |
| Contact | `ContactPage.tsx` | Phase 8 |
| Admin | `AdminPage.tsx` | Phase 8 (no TextureManager) |

### v1.0 done definition
- [ ] All acceptance criteria above pass
- [ ] No placeholder or "coming soon" text anywhere in the UI
- [ ] Privacy page covers all required topics
- [ ] `PlaceholderPage.tsx` deleted; no dead imports
- [ ] All tests passing at coverage targets; type checking passes
- [ ] Magnus has played at least one full game on each difficulty (Thrall, Karl, Jarl) with both piece styles (ornate and textured)
- [ ] Tagged `v1.0.0` on main
- [ ] Magnus links it from `hultberg.org` (or wherever he chooses)

---

## Testing strategy

This phase adds back-end routes (unit-testable via Vitest Worker pool) and front-end components (smoke tests via Vitest browser pool).

**Back-end priority:** `requireAdmin` middleware, contact route (Turnstile validation + rate limit + emailer), admin CRUD routes, ban check at verify.

**Front-end:** Smoke tests (mount without crash) for `AdminPage.tsx` and `ContactPage.tsx` — these components are mostly display logic driven by API calls, so deep rendering tests have low ROI.

**Coverage:** maintain the project's 95%/90% targets.

---

## Pre-commit checklist

- [ ] On a feature branch (not main)?
- [ ] `bun run test` passes
- [ ] `bun run typecheck` passes
- [ ] `bun run build` succeeds
- [ ] Coverage at or above targets
- [ ] No secrets committed (Turnstile keys, recipient email in `.dev.vars` not committed)
- [ ] Migration tested locally with `wrangler d1 migrations apply hnefatafl-db`
- [ ] `REFERENCE/environment-setup.md` updated (Turnstile secret, admin bootstrap command)
- [ ] `PlaceholderPage.tsx` deleted and all references removed

---

## PR workflow

Branch prefix: `feature/phase-8-` (or split into sub-branches if preferred).

Suggested split (optional):
1. `feature/phase-8-db-migration` — schema + migration only (tiny, quick to review)
2. `feature/phase-8-admin` — admin middleware + routes + AdminPage
3. `feature/phase-8-contact` — contact route + Emailer extension + ContactPage
4. `feature/phase-8-v1-polish` — privacy, placeholder removal, README, parity sweep

Run `/review-pr` on each PR before merging.

---

## Prototype references

- [`AdminPage.tsx`](./ORIGINAL_IDEA/ClaudeShipSource/src/pages/AdminPage.tsx)
- [`ContactPage.tsx`](./ORIGINAL_IDEA/ClaudeShipSource/src/pages/ContactPage.tsx)
- [`PrivacyPage.tsx`](./ORIGINAL_IDEA/ClaudeShipSource/src/pages/PrivacyPage.tsx)
- [`supabase/functions/admin/index.ts`](./ORIGINAL_IDEA/ClaudeShipSource/supabase/functions/admin/index.ts)
- [`supabase/functions/contact/index.ts`](./ORIGINAL_IDEA/ClaudeShipSource/supabase/functions/contact/index.ts)

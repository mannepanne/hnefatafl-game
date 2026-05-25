# Admin panel and contact form

**When to read this:** Understanding the admin authorisation model, the user management API, ban enforcement, or the contact form's Turnstile and rate-limit flow.

**Related documents:**
- [environment-setup.md](./environment-setup.md) — admin bootstrap SQL, Turnstile secrets
- [ADR: bare-app-mount CSRF bypass](./decisions/2026-05-25-bare-app-mount-csrf-bypass.md) — why `/api/contact` mounts outside the CSRF chain
- [ADR: email provider abstraction](./decisions/2026-05-12-email-provider-abstraction.md) — `Emailer` interface, Cloudflare Email Sending vs Resend

---

## Admin panel

### Authorisation model

Admin access is determined by the `is_admin` column on `leaderboard_profiles`. There is no UI or API to set this flag — it is granted by direct SQL only (see [environment-setup.md — Admin bootstrap](./environment-setup.md#admin-bootstrap)).

The `requireAdmin` middleware (`src/worker/middleware/admin.ts`) gates every admin route:

1. Reads `c.var.user` set by `sessionMiddleware` — returns 403 if null (unauthenticated).
2. Queries `SELECT is_admin FROM leaderboard_profiles WHERE user_id = ?` — returns 403 if no row or `is_admin = 0`.
3. Attaches `c.var.adminProfile = { userId }` for downstream handlers (avoids a second DB round-trip per request).

Admin routes are mounted on the `authedApp` subrouter, so `sessionMiddleware` and `csrfMiddleware` both run before `requireAdmin`.

### API endpoints

All endpoints are under `/api/admin/*` and require `is_admin = 1`.

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/admin/stats` | Aggregate counts: `totalUsers`, `totalGames`, `recentSignups` (last 30 days) |
| `GET` | `/api/admin/users` | Full user list with game count; optional `?search=` filters by email or display name (case-insensitive LIKE) |
| `GET` | `/api/admin/users/:id/export` | Profile + all game results as a JSON attachment (`Content-Disposition: attachment`) |
| `PATCH` | `/api/admin/users/:id` | Update any subset of `{ displayName, isPublic, isBanned }`; self-patch and `isAdmin` modifications are rejected |
| `DELETE` | `/api/admin/users/:id` | Hard-delete profile (cascades to `game_results`); self-delete and admin-delete are rejected |

**Self-protection rules:** `PATCH` and `DELETE` both check `targetId === adminId` and return 400 (`cannot_modify_self` / `cannot_delete_self`). `DELETE` additionally checks `is_admin === 1` on the target and returns 400 (`cannot_delete_admin`).

**`isAdmin` is immutable via API.** `PATCH` explicitly checks for an `isAdmin` key in the raw request body and returns 400 (`cannot_modify_admin_flag`) if present, regardless of the value.

### Ban enforcement

Setting `isBanned: true` via `PATCH /api/admin/users/:id` writes `is_banned = 1` to `leaderboard_profiles`.

Enforcement happens at magic-link verification (`src/worker/routes/auth.ts`): after a valid token is consumed, the handler looks up the profile and returns 403 (`account_banned`) if `is_banned = 1`. No session is created.

**Existing sessions are not revoked.** A banned user who is already signed in can continue playing until their 90-day session cookie expires or they sign out manually. Active revocation would require a KV revocation list checked on every authenticated request — not worth the complexity for a solo project.

Banned users remain visible on the leaderboard. Hard-delete is the removal mechanism.

### Front-end (`src/client/pages/AdminPage.tsx`)

The admin page checks `currentUser` (passed from `App.tsx`) and watches for a 403 from `GET /api/admin/users` — either condition renders "Access denied." without redirecting.

Client-side search filters the already-fetched user list in memory using `String.includes` — no additional API calls on each keystroke.

Export triggers a programmatic `<a download>` click via `URL.createObjectURL` on the blob response from `GET /api/admin/users/:id/export`.

React Query (`@tanstack/react-query`) manages all data fetching and cache invalidation. `onRefresh` calls `queryClient.invalidateQueries` for both `admin-users` and `admin-stats` keys after any mutation.

---

## Contact form

### Overview

The contact form (`POST /api/contact`) lets anonymous and signed-in users send a message to the maintainer. It is bot-protected by Cloudflare Turnstile and rate-limited by IP.

The route mounts **directly on `app`** (before the `authedApp` CSRF chain) — see the [bare-app-mount ADR](./decisions/2026-05-25-bare-app-mount-csrf-bypass.md) for the security reasoning. No session or CSRF token is required.

### Request flow

```
POST /api/contact  { email, message, turnstileToken }
  │
  ├─ 1. Parse + validate body (zod: email format, message 1–5000 chars, token non-empty)
  │       → 400 invalid_request on failure
  │
  ├─ 2. Verify Turnstile token server-side
  │       POST https://challenges.cloudflare.com/turnstile/v0/siteverify
  │         secret=TURNSTILE_SECRET_KEY, response=token, remoteip=CF-Connecting-IP
  │       → 400 turnstile_failed on any failure (non-2xx, success=false, network error)
  │       Fail-closed: any error rejects the request, never swallows-and-proceeds
  │
  ├─ 3. Rate-limit by IP (KV key: contact_rl:{ip}, fixed window 3/hr, TTL 3600s)
  │       → 429 rate_limit_exceeded if count >= 3
  │
  ├─ 4. Send notification via Emailer.sendContactNotification(fromEmail, message)
  │       Subject: "Hnefatafl contact — {fromEmail}"
  │       Reply-To: {fromEmail}  ← allows direct reply from inbox
  │       Message is not stored in D1 — exists only in the email
  │
  └─ 5. 200 { ok: true }
```

**Why Turnstile before rate-limit:** Verifying the token first prevents an attacker from burning a victim's IP quota by sending junk requests with an invalid token. Only bot-check passers count against the rate limit.

### Turnstile integration

**Client-side** (`src/client/pages/ContactPage.tsx`): the widget is rendered imperatively via `window.turnstile.render()`. The script is loaded lazily on mount — if it is already present in `document.head`, the existing element's `load` event is used instead of injecting a duplicate. The site key is read from `import.meta.env.VITE_TURNSTILE_SITE_KEY`, baked into the bundle at build time.

**Server-side** (`src/worker/routes/contact.ts`): `TURNSTILE_SECRET_KEY` is a Worker secret (set via `wrangler secret put`). The entire siteverify call is wrapped in try/catch — any exception returns 400, never passes through.

### Emailer

`sendContactNotification(fromEmail, message)` is defined on the `Emailer` interface (`src/worker/email/emailer.ts`) and implemented by both providers:

- **`CloudflareEmailer`** — sends a real email via Cloudflare Email Sending; recipient is `env.CONTACT_RECIPIENT_EMAIL` (set in `wrangler.toml [vars]`).
- **`DevEmailer`** — logs the notification to the Worker console; no email sent. Active locally when `EMAIL_PROVIDER=dev` in `.dev.vars`.

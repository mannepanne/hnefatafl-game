# ADR: API routes may mount on the bare app router (bypassing CSRF/session middleware) only when explicitly justified

**Date:** 2026-05-25
**Status:** Active

---

## Decision

Certain `/api/*` routes mount directly on the bare `app` router rather than the `authedApp` chain that runs CSRF and session middleware. This is permitted only when the route carries its own equivalent anti-abuse mechanism and that mechanism is documented here.

## Context

The Worker's Hono setup has two chains:

- **`app`** — bare router; no session, no CSRF check
- **`authedApp`** — mounts on `app`; runs session cookie parsing and, on mutating requests, an Origin-header CSRF check

Routes that need session data naturally mount on `authedApp`. Routes that neither need a session nor carry CSRF risk may mount on `app` to avoid a `Set-Cookie` header on their responses — desirable for cacheable or cookieless endpoints.

The question is: which routes are safe to mount on `app`, and why?

## Currently documented exceptions

### `/api/contact` — contact form submission

**Why bare-app is correct:**

`/api/contact` requires a Cloudflare Turnstile token in every request body. Turnstile tokens are single-use, time-limited, and minted by the Cloudflare challenge widget after a client-side interaction. An attacker mounting a cross-site request forgery attack cannot mint a valid token on behalf of the victim, so a forged cross-site POST fails at Turnstile regardless of the request Origin.

Adding the CSRF Origin check here would reject legitimate cookieless submissions (e.g. a user who has never signed in) without closing any attack vector the Turnstile token does not already close. The Origin check is therefore redundant and omitted.

**Additional anti-abuse:** IP-based rate limiting (3 submissions per hour, stored in KV).

### `/api/leaderboard` — leaderboard read

**Why bare-app is correct:**

The leaderboard is a public read-only endpoint. There is no mutation and no user data at risk. Mounting on `authedApp` would attach a session cookie to every leaderboard response, breaking edge-cache behaviour and adding unnecessary overhead for anonymous visitors.

No CSRF risk exists on a side-effect-free GET.

## Alternatives considered

- **Mount everything on `authedApp`:** Simple, consistent. Rejected because it sends `Set-Cookie` on public-read responses, breaking edge caching, and it would reject legitimate cookieless contact-form submissions.
- **Per-route CSRF opt-out flag:** More granular but adds complexity to the middleware chain. The current pattern (explicit bare-mount with documented justification) achieves the same safety guarantee more visibly.
- **Invert contact form order: rate-limit before Turnstile:** Rejected. Verifying the Turnstile token before applying the rate cap prevents attackers from burning a victim's IP quota with junk tokens. Only requests that pass the bot challenge count against the rate limit.

## Implications

**Adding a new bare-mount route:** Read this ADR. If the route is a mutating endpoint that lacks an equivalent anti-forgery mechanism, it must mount on `authedApp` instead. Document the justification here if an exception is warranted.

**Removing Turnstile from `/api/contact`:** Would reopen the CSRF surface. Either add the Origin check back (requiring authentication or a Turnstile-less design), or keep Turnstile as the primary anti-abuse layer.

---

## References

- Spec: `SPECIFICATIONS/08-admin-and-contact.md`
- Related: `src/worker/routes/contact.ts` — Turnstile verification and rate-limiting implementation

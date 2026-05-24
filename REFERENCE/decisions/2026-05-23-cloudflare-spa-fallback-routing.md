# ADR: Route SPA-handled paths separately from Worker API paths

**Date:** 2026-05-23
**Status:** Active

---

## Decision

Any URL that needs to reach the Cloudflare Worker must be routed under `/api/`. URLs that the SPA handles (e.g. magic-link callbacks, OAuth callbacks) must use a non-`/api/` path and complete their work via JS `fetch()` to the corresponding `/api/` endpoint.

## Context

Magic-link sign-in was silently broken in production. Users clicked the link in their email, the page appeared to reload with no change, and they remained signed out.

Root cause: `wrangler.toml` sets `not_found_handling = "single-page-application"` under `[assets]`. This instructs Cloudflare to serve `dist/client/index.html` for any request whose path does not match a static file — including `/api/auth/verify?token=…`. The interception happens at the CDN edge before the Worker is invoked, so the Worker never sees the verify request. Browser navigation (clicking a link) always takes this path. JavaScript `fetch()` calls are not intercepted.

A second compounding factor: Gmail's link-scanning bot (Google LLC, ASN 15169) fetches links in emails ~2 seconds after delivery to check for phishing. The scanner makes a plain HTTP GET, which also hits the CDN edge before the Worker — so even if the Worker could see navigation requests, the scanner would have consumed the single-use token first.

Both issues were confirmed via `wrangler tail` (no Worker invocation logged when the link was clicked) and by observing the scanner's IP in the referer logs.

## Alternatives considered

- **Change `not_found_handling` away from `single-page-application`:** Would break client-side navigation — every direct URL (e.g. `/privacy`, `/sign-in`) would 404 instead of serving the SPA.
- **Keep the verify URL under `/api/` and use a service worker to intercept:** Over-engineered; adds a service-worker layer to an otherwise simple app.
- **Two-step verify: GET renders a "Click to continue" page, POST consumes the token:** The correct long-term fix for scanner pre-consumption (see TD-018), but scope-exceeds a hotfix.
- **Chosen: SPA handles `/auth/verify`, completes via JS fetch to `/api/auth/verify`:** Browser navigation to `/auth/verify` serves `index.html` as normal. The SPA detects the path, renders a `VerifyPage`, and calls `fetch('/api/auth/verify?token=…', { redirect: 'follow' })`. JS fetch calls are not intercepted by the SPA fallback and reach the Worker. After the fetch the cookie is set; `fetchCurrentUser()` confirms success.

## Reasoning

JS `fetch()` calls bypass the `not_found_handling` SPA fallback because they are API calls, not navigations — the CDN routes them to the Worker correctly. The fix keeps both the CDN behaviour and the Worker untouched; only the URL in the email and a small SPA routing addition are required.

The Gmail scanner case is also resolved: bots fetch HTML and do not execute JS, so they receive `index.html` at `/auth/verify` and never call `fetch('/api/auth/verify')`. The single-use token survives until the user's browser executes the JS.

## Trade-offs accepted

- Any future URL that needs Worker-side processing (OAuth callbacks, payment webhooks, etc.) must follow the same two-hop pattern if it uses a clean URL. Using an `/api/` path directly is always fine and avoids the two-hop overhead.
- The verify flow is now two network requests instead of one (fetch to `/api/auth/verify` + `fetchCurrentUser()`). Both are sub-100ms on warm Workers; the UX difference is imperceptible.

## Implications

**Rule going forward:** If a URL needs the Worker, either use an `/api/` prefix, or use a clean URL + SPA + JS fetch. Never rely on a non-`/api/` URL being navigated to and processed server-side — the SPA fallback will intercept it.

**Applies to:** OAuth callbacks, any future magic-link or email-confirmation variants, Stripe/payment webhooks if ever added.

---

## References

- Related ADRs: [2026-05-12-cloudflare-only-stack.md](./2026-05-12-cloudflare-only-stack.md)
- Technical debt: TD-018 — the GET-based scanner-prefetch problem; the two-step POST fix remains the long-term solution (tracked as GitHub issue)
- PR #23: Fix magic-link sign-in (Cloudflare SPA routing intercepts verify URL)
- PR #44: Add URL slugs for all navigable views — extends the SPA fallback pattern to a full catalogue of user-facing paths (`/how-to-play`, `/privacy`, `/leaderboard`, `/sign-in`, `/profile`, `/game`), all deep-linkable via the same `not_found_handling = "single-page-application"` fallback

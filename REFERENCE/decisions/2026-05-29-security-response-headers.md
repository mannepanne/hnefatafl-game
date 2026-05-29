# ADR: Security response headers set in the Worker; CSP enforced, HSTS at the edge, preload declined

**Date:** 2026-05-29
**Status:** Active

---

## Decision

Security response headers (Content-Security-Policy, X-Content-Type-Options, X-Frame-Options, Referrer-Policy, Permissions-Policy) are added to **every** response by a single `withSecurityHeaders()` wrapper in the Worker's `fetch()` handler. The CSP is **enforced** from the outset (not Report-Only). HSTS is **not** set in code — it stays at the Cloudflare edge as the single source of truth. HSTS `preload` is **declined**.

## Context

A scan on [securityheaders.com](https://securityheaders.com/) returned a **D**: the site sent only `Strict-Transport-Security` (set at the Cloudflare edge) and none of the other standard security headers. The grade was purely a matter of missing headers, not a misconfiguration.

HTML documents are served by the static-asset binding (`env.ASSETS.fetch()`), not by Hono — so a Hono-only middleware would never touch the document securityheaders.com actually scans. The headers had to attach to both the API responses and the asset responses.

## Alternatives considered

- **Hono `secureHeaders` middleware:** Idiomatic, but only runs on `/api/*` responses. The scanned document is an asset, so this would leave the main gap open. Rejected.
- **A `_headers` file (Cloudflare static-assets convention):** Cloudflare-native and simple, but only covers asset responses (not the API), can't be unit-tested in `workerd`, and relies on `_headers` support semantics for Workers Assets. Rejected in favour of one testable code path.
- **Chosen: a `withSecurityHeaders()` wrapper in the Worker `fetch()`:** One place sets headers for both the Hono API and the ASSETS branch. Testable in the real `workerd` pool, covers the scanned document, and keeps a single source of truth for the policy.
- **CSP Report-Only first, then enforce:** Safer rollout, but requires a report-collection endpoint and a follow-up flip, and doesn't protect users until flipped. Rejected because every external resource was audited up front (see below), making the residual risk of direct enforcement low.

## Reasoning

**CSP enforced, not Report-Only.** Every external origin the app loads was audited and allowlisted: Google Fonts (`fonts.googleapis.com` style, `fonts.gstatic.com` files), the Cloudflare Web Analytics beacon (`static.cloudflareinsights.com` script, `cloudflareinsights.com` telemetry), and Turnstile on the contact form (`challenges.cloudflare.com` script + iframe). The 3D board loads only local textures and `OrbitControls` — no external CDN or HDRIs. `script-src` carries no `'unsafe-inline'` because the built `dist/client/index.html` contains zero inline scripts (verified against build output); `style-src` keeps `'unsafe-inline'` for React/R3F runtime style attributes, which is standard and does not affect the grade. The CSP is therefore coupled to those three integrations — adding or removing one means updating the policy.

**HSTS at the edge, not in code.** HSTS was already set via the Cloudflare dashboard. Setting it again in the Worker would create two sources of truth that can silently diverge, and would emit an HSTS header in non-HTTPS dev/test environments where it is meaningless. One source — the edge — is correct.

**Preload declined.** HSTS `preload` (via hstspreload.org) commits the **entire** `hultberg.org` registrable domain and all its subdomains to HTTPS-only, semi-permanently and slow to reverse. `hultberg.org` hosts another project, so this is a cross-project commitment with no grade benefit (A/A+ does not require preload). Declined.

## Trade-offs accepted

- `style-src 'unsafe-inline'` is permitted. This is unavoidable with React/R3F inline style attributes and weakens style-injection protection, but has no script-execution impact and no grade effect.
- The CSP must be kept in sync with the app's external integrations. A future integration (new font host, analytics provider, embed) will be blocked until its origin is added — an intentional fail-closed posture, but one that can surface as a console error if forgotten. The `security-headers.test.ts` CSP-contents assertion guards against silently dropping an existing origin.
- The grade is only confirmable post-deploy. securityheaders.com scans the live site, and the root HTML is edge-cached — a stale copy can mask the change until the cache is purged (see `REFERENCE/troubleshooting.md`).

## Implications

- **Adding a new external resource** (font host, script, iframe, API) requires adding its origin to the relevant CSP directive in `src/worker/middleware/security-headers.ts`, or it will be blocked.
- **Changing analytics or bot-protection providers** means revisiting `script-src`/`connect-src`/`frame-src`.
- **Re-enabling HSTS preload** would need its own decision (and a deliberate cross-project commitment for `hultberg.org`); it is intentionally out of scope here.

---

## References

- Related ADR: [2026-05-25-bare-app-mount-csrf-bypass.md](./2026-05-25-bare-app-mount-csrf-bypass.md) — other Worker-layer security decisions (Turnstile, CSRF)
- Implementation: `src/worker/middleware/security-headers.ts`, wired in `src/worker/index.ts`
- Tests: `tests/worker/security-headers.test.ts`
- Operational note: `REFERENCE/troubleshooting.md` → "Header / HTML change deployed but the live site still shows the old version"

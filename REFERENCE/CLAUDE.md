# Reference Documentation Library

Auto-loaded when working with files in this directory. How-it-works documentation for implemented features.

## Files in this directory

### [testing-strategy.md](./testing-strategy.md)
**When to read:** Writing tests, setting up test coverage, or implementing TDD workflow.

Complete testing philosophy, framework setup (Vitest), test categories, coverage requirements, and CI/CD integration.

### [environment-setup.md](./environment-setup.md)
**When to read:** Setting up local development, configuring secrets, or deploying to production.

Environment variables, API key configuration, third-party service setup (Supabase, Readwise, Perplexity, Resend).

### [troubleshooting.md](./troubleshooting.md)
**When to read:** Debugging issues, fixing deployment problems, or resolving API integration errors.

Common issues and solutions for local development, deployment, and API integrations.

### [pr-review-workflow.md](./pr-review-workflow.md)
**When to read:** Starting a new feature, creating PRs, or running any kind of review.

How to use `/review-spec` (pre-implementation), `/review-pr`, and `/review-pr-team` skills.

### [safety-harness.md](./safety-harness.md)
**When to read:** A safety-harness block or ask dialog fired and you want to understand what's going on, you want to add a pattern, or you want to bypass the hook for a legitimate use.

What's caught at block / ask tier, what's deliberately not caught, how the inline `SAFETY_HARNESS_OFF=1` bypass works (and its limits), how the hook composes with the allowlist, how to extend patterns + tests.

### [scratch-write-hook.md](./scratch-write-hook.md)
**When to read:** Reviewing or extending the `Write` auto-approval for `<project>/SCRATCH/`, debugging a SCRATCH/ Write prompt that fired unexpectedly, or removing the hook if upstream Claude Code fixes the underlying matcher.

What the hook approves and why, where it sits in the call path alongside `safety-harness.sh`, what's deliberately out of scope (symlinks, exotic filenames), how to extend, and the rollback path if the upstream defect is fixed. Decision rationale at [`decisions/2026-04-26-scratch-write-pretooluse-hook.md`](./decisions/2026-04-26-scratch-write-pretooluse-hook.md).

### [admin-and-contact.md](./admin-and-contact.md)
**When to read:** Understanding the admin authorisation model, user management API, ban enforcement, or the contact form's Turnstile and rate-limit flow.

Admin `requireAdmin` middleware, all five `/api/admin/*` endpoints, self-protection rules, ban enforcement at verify time, contact form parse → Turnstile fail-closed → rate-limit → email flow, client-side Turnstile lazy-loading, and the `Emailer` interface.

### [post-game-claim-flow.md](./post-game-claim-flow.md)
**When to read:** Debugging anonymous game claims after sign-in, modifying the magic-link auth round-trip, or extending the pending game feature.

localStorage-staging pattern that bridges the cold-page-reload boundary in magic-link auth: save → send link → verify → claim.

### [game-engine.md](./game-engine.md)
**When to read:** Understanding engine internals, investigating a capture or win-condition bug, extending AI difficulty, or archiving the Phase 2 spec.

Module layout, pure functional state machine, injectable dependencies, custodial/shield-wall capture rules, king capture modes, win condition ordering, AI difficulty dispatch, evaluator factors, and performance targets.

### [decisions/](./decisions/)
**When to read:** Making architectural decisions, choosing between alternatives, or looking up why something was built the way it was.

Architecture Decision Records (ADRs) — permanent log of significant technical choices, alternatives considered, and trade-offs accepted.

### [TEMPLATE-UPDATES/](./TEMPLATE-UPDATES/)
**When to read:** Rolling out a template improvement to a derivative project, or formalising a new improvement so future derivative projects can adopt it.

Migration packets that describe template changes in conceptual terms plus a file manifest, so a Claude in another project can compare against local files and apply the improvement without clobbering customisations.

# Architecture Decision Records (ADRs)

Auto-loaded when working with files in this directory. Documents architectural decisions and their reasoning.

---

## What are ADRs?

**Architecture Decision Records** capture the reasoning behind significant technical choices. They prevent re-debating decisions by documenting:

- What was decided
- Why this came up
- What alternatives were considered
- Why this option won
- What trade-offs were accepted

**Key insight:** Written reasoning compounds. Opinions evaporate.

---

## When to create an ADR

**Create an ADR when making decisions that:**
- Affect architecture beyond today's PR
- Choose between meaningful alternatives (library, pattern, API design)
- Involve significant trade-offs
- Decide NOT to do something (equally important)
- Will constrain or enable future work

**Don't create for:**
- Tactical implementation details (belongs in code comments)
- Obvious choices (no alternatives considered)
- Easily reversible decisions
- Preferences without reasoning

**Rule of thumb:** If you spent >15 minutes debating it with reasoning, it probably deserves an ADR.

---

## How it works

### When decision is made

**Claude's role:**
1. Recognize when a decision "outlasts today's PR"
2. Prompt: "This decision affects future architecture. Should I create an ADR in REFERENCE/decisions/?"
3. User confirms or declines
4. If confirmed, Claude creates ADR using template format

**User's role:**
- Confirm when Claude suggests ADR
- Or request ADR explicitly: "Let's document this decision"

### Before making similar decision

**Search precedent first:**
```bash
grep -r "library" REFERENCE/decisions/
grep -r "authentication" REFERENCE/decisions/
```

**Follow existing ADR unless:**
- New information invalidates the reasoning
- Context has changed significantly
- Trade-offs no longer apply

**If superseding:** Create new ADR referencing the old one, mark old as "Superseded"

---

## ADR format

**Filename:** `YYYY-MM-DD-{topic}.md` (chronological + descriptive)

**Example:** `2026-03-29-jwt-authentication.md`

**Template:**
```markdown
# ADR: {What you decided}

**Date:** YYYY-MM-DD
**Status:** Active | Superseded | Deprecated
**Supersedes:** (if applicable)

---

## Decision

[One sentence: what was decided]

## Context

[Why this decision came up. What problem are we solving?]

## Alternatives considered

- **Option A:** [Description] - [Why not this]
- **Option B:** [Description] - [Why not this]
- **Chosen: Option C:** [Description] - [Why this won]

## Reasoning

[Detailed explanation of why this option was chosen]

[Key factors that influenced the decision]

## Trade-offs accepted

[What we gave up by choosing this]

[Limitations or constraints this introduces]

## Implications

[What this enables going forward]

[What this prevents or makes harder]

---

## References

- Related ADRs: (if applicable)
- External resources: (if applicable)
- Relevant specs: (if applicable)
```

---

## ADR Index

**Format:** Listed chronologically (newest first)

- [2026-07-09 — Reviewer agents are read-only, and PR reviewers run in an isolated worktree](./2026-07-09-read-only-reviewer-agents.md) — why a reviewer must never `git checkout` (it silently strands the operator's commits), why the root cause was agents being told to use the `Read` tool on files the PR changed, why `git show FETCH_HEAD:<path>` is the correct read, why a `deny` rule or safety-harness pattern is the wrong layer (session-wide, can't see subagents), and why `/review-spec` is deliberately exempt from worktree isolation.
- [2026-07-09 — Reviewer agents fan out and report to an orchestrator; they do not debate each other](./2026-07-09-fan-out-review-synthesis.md) — why the multi-round "collaborative discussion" phase was removed from `/review-pr-team` and `/review-spec`, why pure fan-out plus orchestrator synthesis captures the value debate produced (severity recalibration) without its unbounded cost, and why unresolved disagreements now surface to the human rather than being negotiated away.
- [2026-05-29 — Security response headers set in the Worker; CSP enforced, HSTS at the edge, preload declined](./2026-05-29-security-response-headers.md) — a single `withSecurityHeaders()` wrapper sets CSP/X-Content-Type-Options/X-Frame-Options/Referrer-Policy/Permissions-Policy on both API and asset responses; CSP is enforced (all external origins audited: Google Fonts, Cloudflare Insights, Turnstile), HSTS stays at the edge to avoid a second source of truth, and `preload` is declined to avoid committing all of `hultberg.org`.
- [2026-05-25 — API routes may mount on bare app router only when explicitly justified](./2026-05-25-bare-app-mount-csrf-bypass.md) — `/api/contact` (Turnstile anti-abuse) and `/api/leaderboard` (avoid Set-Cookie for edge caching) bypass CSRF/session middleware; each exception is documented and justified in the ADR.
- [2026-05-23 — Route SPA-handled paths separately from Worker API paths](./2026-05-23-cloudflare-spa-fallback-routing.md) — Cloudflare's `not_found_handling=single-page-application` intercepts browser navigation before the Worker; JS `fetch()` bypasses it. Any URL needing Worker processing must use `/api/` or a SPA path + JS fetch two-hop.
- [2026-05-22 — Leaderboard side/difficulty filters deferred](./2026-05-22-leaderboard-filter-deferral.md) — Phase 6 ships without per-side/per-difficulty filter controls; single ranked list is sufficient for v1.0 and avoids premature UI complexity.
- [2026-05-17 — Pin R3F to v8, Drei to v9, three.js to 0.176.0 for React 18 compatibility](./2026-05-17-r3f-r18-version-lock.md) — R3F v9 requires React 19; exact-pin the trio to the last tested set that works with React 18. Re-evaluate when migrating to React 19 in v0.2.
- [2026-05-16 — `getValidMoves` and `getAllMovesForSide` accept `GameState`, not raw board](./2026-05-16-getvalidmoves-state-signature.md) — full `GameState` parameter instead of `(Piece | null)[][]`; one explicit cast at the single call site in `makeMove` where only a locally-built board is available.
- [2026-05-16 — Phase 2 purity boundary — injectable dependencies, dropped UI state](./2026-05-16-phase2-purity-boundary.md) — `Math.random`, `Date.now()`, and `IdCounter` are injectable; `selectedPiece`/`validMoves`/`lastMove` removed from `GameState`. Enables deterministic tests without module mocking.
- [2026-05-12 — Build the port on a pure Cloudflare stack (no Supabase)](./2026-05-12-cloudflare-only-stack.md) — every backend primitive (compute, DB, object storage, KV, email, bot challenge) is Cloudflare; trade Supabase RLS for explicit Worker-side authorisation. Cost is the binding constraint.
- [2026-05-12 — Send email through an Emailer interface — Cloudflare Email Sending primary, Resend fallback](./2026-05-12-email-provider-abstraction.md) — single `Emailer` interface with `CloudflareEmailer` (beta, primary) and `ResendEmailer` (from `hultberg.org`, fallback). Manual switchover via Wrangler secret + redeploy.
- [2026-04-26 — PreToolUse hook as the authoritative path for silencing SCRATCH/ Write prompts](./2026-04-26-scratch-write-pretooluse-hook.md) — `Write(/SCRATCH/*)` allow-list entries empirically don't silence the prompt across five sightings; a project-local `PreToolUse` hook emits `permissionDecision: "allow"` and is the supported path until upstream is fixed. Operations reference at [`REFERENCE/scratch-write-hook.md`](../scratch-write-hook.md).
- [2026-04-26 — Pin allow-list rules to subcommands when binaries can evaluate code](./2026-04-26-allowlist-pinning-principle.md) — when adding to `permissions.allow`, pin to specific subcommands for binaries with `-c`/`-e`/`-m` style code-eval (`python3`, `node`, `bash`); allow at binary level for pure data transformers with no shell-out (`jq`). Companion to the threat-model ADR — that one sets the posture, this one sets the granularity. Includes a per-binary risk table.
- [2026-04-25 — PR review system assumes a solo trusted contributor](./2026-04-25-pr-review-threat-model.md) — why permissions and reviewer-agent severity defaults are calibrated for a single-contributor or small-trusted-team setting, what's in/out of scope, and the tightening checklist for derivative projects whose contributor model differs.
- [2026-04-22 — Opt-in config flag for the review system, with local override](./2026-04-22-prreviewmode-opt-in-config.md) — why `prReviewMode` is a tri-state enum (`enabled` / `disabled` / `prompt-on-first-use`), why the template default is the prompt state, why there's a gitignored local override, and why the gate logic is canonical-not-copied (single source of truth in `.claude/skills/review-gate.md`, referenced from each skill's Step 0 rather than duplicated).
- [2026-04-22 — Tiered PR review via a triage dispatcher](./2026-04-22-tiered-pr-review-dispatcher.md) — why `/review-pr` triages into light/standard/team tiers, why the rubric lives in a prompt, and why `/review-pr-team` stays independent.

---

## Example ADR

See [TEMPLATE-adr.md](./TEMPLATE-adr.md) for a complete example.

---

## Integration with other docs

**ADRs complement:**
- **SPECIFICATIONS/** - Plans reference ADRs for context ("We're doing X because ADR-015")
- **REFERENCE/** - How-it-works docs reference ADRs for "why this way"
- **Code comments** - Link to relevant ADR for architectural choices
- **PR descriptions** - Mention ADR if decision was made during PR work

**ADRs are permanent:**
- Committed to version control
- Survive compaction, crashes, months
- Searchable and linkable
- Build institutional knowledge over time

---

## Best practices

**Writing ADRs:**
- Be specific about alternatives (not "considered other options")
- Explain reasoning clearly (someone reading 6 months later should understand)
- Include trade-offs honestly (every choice has downsides)
- Use British English (project standard)
- Keep concise but complete

**Maintaining ADRs:**
- Never delete (mark as Superseded instead)
- Update index in this CLAUDE.md when adding new ADR
- Link related ADRs together
- Reference from specs/docs where relevant

**Using ADRs:**
- Search before making similar decision
- Follow precedent unless context changed
- Create new ADR if superseding old decision
- Link to ADRs in PR descriptions for context

---

## Credits

Inspired by:
- [Michael Nygard's ADR pattern](http://thinkrelevance.com/blog/2011/11/15/documenting-architecture-decisions)
- LinkedIn post about preventing re-debate of settled decisions
- Experience with Claude Code sessions losing decision context

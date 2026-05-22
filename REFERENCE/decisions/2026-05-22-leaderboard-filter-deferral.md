# ADR: Leaderboard side/difficulty filters deferred

**Date:** 2026-05-22
**Status:** Accepted
**Phase:** 6 — Leaderboard and profile

## Context

The project-outline.md master specification mentions side and difficulty filters as a v1.0 leaderboard feature. Phase 6 ships a flat top-100 list ordered by wins without filters.

## Decision

Side/difficulty filters on `GET /api/leaderboard` are deferred to v1.x. Phase 6 ships an unfiltered top-100 table only.

## Reasoning

1. **Faithful-port principle** — the prototype `LeaderboardPage.tsx` has no filters; adding them is a feature addition, not a port obligation.
2. **Edge-cache fragmentation** — filter parameters would require separate cache keys per filter combination, fragmenting the 60 s edge cache and increasing origin reads.
3. **Per-user filtered stats already available** — the profile page's Win Rate donut provides filterable attacker/defender/difficulty breakdowns for the signed-in user. The leaderboard covers the public ranking use case adequately without filters.
4. **Scope control** — Phase 6 is already large (five endpoints, two pages, migration). Excluding filters keeps the chunk focused and shippable.

## Consequences

- `GET /api/leaderboard` has no `?side=` or `?difficulty=` query parameters.
- Users who want filtered stats must visit their own Profile page.
- The flat list is acceptable at launch scale (≤ 100 rows shown).

## Future fix

When filters are needed: implement `?side=attackers|defenders` and `?difficulty=thrall|karl|jarl` query params with separate cache keys per combination. File a new ADR before implementing to document the cache key strategy chosen. The existing response shape requires no breaking changes — filters are purely additive.

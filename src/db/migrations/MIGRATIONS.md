# Migrations

## Two-system tracking — read this before touching migration files

This project uses **two separate migration tracking systems** that operate independently:

### 1. Wrangler D1 migrations (`db:apply:local` / `db:apply`)

`bun run db:apply:local` runs `wrangler d1 migrations apply hnefatafl-db --local`, which applies **all SQL files in this folder in lexicographic order** and records each applied file in a `d1_migrations` table inside D1 itself.

This is the canonical deployment mechanism. Use it for all schema changes.

### 2. Drizzle Kit journal (`meta/_journal.json`)

`bun run db:generate` reads `src/db/schema.ts`, compares against the journal, and generates a new numbered SQL file containing the diff DDL.

**The journal only lists Drizzle-generated files** (`0000_orange_vindicator.sql`). It intentionally does not list hand-authored files like `0001_site_stats_seed.sql`. This is correct — Drizzle Kit must not modify the seed file.

### Why this matters

Do **not** run `drizzle-kit migrate` for deployments — it would try to apply only the Drizzle-tracked file and skip the seed. Always use `bun run db:apply` (wrangler).

Do **not** try to "fix" the journal to include `0001_site_stats_seed.sql` — Drizzle would attempt to generate diffs against it and break future migrations.

## Files

| File | Origin | Purpose |
|---|---|---|
| `0000_orange_vindicator.sql` | Drizzle-generated | Schema DDL — all three tables with CHECK constraints |
| `0001_site_stats_seed.sql` | Hand-authored | Seeds the `site_stats` singleton row (idempotent) |
| `0002_phase5_auth_schema.sql` | Hand-authored | Phase 5 auth — adds `email` to `leaderboard_profiles`, unique index on `display_name`, FK ON DELETE CASCADE on `game_results`; both tables rebuilt using SQLite rename pattern |
| `0003_phase6_leaderboard.sql` | Hand-authored | Phase 6 leaderboard — composite index on `game_results(user_id, won)`; backfills display names to `viking_<6-hex>` format |
| `0004_phase8_admin.sql` | Hand-authored | Phase 8 admin — adds `is_banned` column to `leaderboard_profiles` with CHECK constraint |
| `meta/_journal.json` | Drizzle-managed | Drizzle diff baseline — do not edit manually |

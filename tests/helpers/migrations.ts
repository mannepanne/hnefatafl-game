// ABOUT: Shared migration DDL for integration tests — imported by d1-binding, stats, and auth suites.

export const phase4Migrations = [
  {
    name: "0000_orange_vindicator",
    queries: [
      "DROP TABLE IF EXISTS `_pipeline_check`",
      `CREATE TABLE \`game_results\` (
        \`id\` text PRIMARY KEY NOT NULL,
        \`user_id\` text NOT NULL,
        \`won\` integer NOT NULL,
        \`player_side\` text NOT NULL,
        \`difficulty\` text NOT NULL,
        \`duration_seconds\` integer NOT NULL,
        \`move_count\` integer NOT NULL,
        \`played_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
        CONSTRAINT "game_results_won_check" CHECK("game_results"."won" IN (0, 1)),
        CONSTRAINT "game_results_player_side_check" CHECK("game_results"."player_side" IN ('attackers', 'defenders')),
        CONSTRAINT "game_results_difficulty_check" CHECK("game_results"."difficulty" IN ('thrall', 'karl', 'jarl')),
        CONSTRAINT "game_results_duration_check" CHECK("game_results"."duration_seconds" >= 0),
        CONSTRAINT "game_results_move_count_check" CHECK("game_results"."move_count" >= 0)
      )`,
      "CREATE INDEX `idx_game_results_user_id` ON `game_results` (`user_id`)",
      `CREATE TABLE \`leaderboard_profiles\` (
        \`user_id\` text PRIMARY KEY NOT NULL,
        \`display_name\` text NOT NULL,
        \`is_public\` integer DEFAULT 0 NOT NULL,
        \`is_admin\` integer DEFAULT 0 NOT NULL,
        \`total_wins\` integer DEFAULT 0 NOT NULL,
        \`total_losses\` integer DEFAULT 0 NOT NULL,
        \`best_time_seconds\` integer,
        \`best_difficulty\` text,
        \`created_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
        \`updated_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
        CONSTRAINT "leaderboard_profiles_display_name_check" CHECK(length("leaderboard_profiles"."display_name") BETWEEN 1 AND 32),
        CONSTRAINT "leaderboard_profiles_is_public_check" CHECK("leaderboard_profiles"."is_public" IN (0, 1)),
        CONSTRAINT "leaderboard_profiles_is_admin_check" CHECK("leaderboard_profiles"."is_admin" IN (0, 1)),
        CONSTRAINT "leaderboard_profiles_best_difficulty_check" CHECK("leaderboard_profiles"."best_difficulty" IS NULL OR "leaderboard_profiles"."best_difficulty" IN ('thrall', 'karl', 'jarl'))
      )`,
      `CREATE TABLE \`site_stats\` (
        \`id\` integer PRIMARY KEY DEFAULT 1 NOT NULL,
        \`total_anonymous_games\` integer DEFAULT 0 NOT NULL,
        \`total_registered_games\` integer DEFAULT 0 NOT NULL,
        \`updated_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
        CONSTRAINT "site_stats_singleton" CHECK("site_stats"."id" = 1),
        CONSTRAINT "site_stats_anonymous_games_check" CHECK("site_stats"."total_anonymous_games" >= 0),
        CONSTRAINT "site_stats_registered_games_check" CHECK("site_stats"."total_registered_games" >= 0)
      )`,
    ],
  },
  {
    name: "0001_site_stats_seed",
    queries: ["INSERT OR IGNORE INTO site_stats (id) VALUES (1)"],
  },
];

export const phase5Migrations = [
  ...phase4Migrations,
  {
    name: "0002_phase5_auth_schema",
    queries: [
      "PRAGMA foreign_keys = OFF",
      `CREATE TABLE \`__new_leaderboard_profiles\` (
        \`user_id\` text PRIMARY KEY NOT NULL,
        \`email\` text NOT NULL,
        \`display_name\` text NOT NULL,
        \`is_public\` integer DEFAULT 0 NOT NULL,
        \`is_admin\` integer DEFAULT 0 NOT NULL,
        \`created_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
        \`updated_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
        CONSTRAINT "leaderboard_profiles_email_unique" UNIQUE(\`email\`),
        CONSTRAINT "leaderboard_profiles_display_name_check" CHECK(length(\`display_name\`) BETWEEN 1 AND 32),
        CONSTRAINT "leaderboard_profiles_is_public_check" CHECK(\`is_public\` IN (0, 1)),
        CONSTRAINT "leaderboard_profiles_is_admin_check" CHECK(\`is_admin\` IN (0, 1))
      )`,
      `INSERT INTO \`__new_leaderboard_profiles\`(\`user_id\`, \`email\`, \`display_name\`, \`is_public\`, \`is_admin\`, \`created_at\`, \`updated_at\`)
        SELECT \`user_id\`, \`user_id\` || '@migration.invalid', \`display_name\`, \`is_public\`, \`is_admin\`, \`created_at\`, \`updated_at\`
        FROM \`leaderboard_profiles\``,
      "DROP TABLE `leaderboard_profiles`",
      "ALTER TABLE `__new_leaderboard_profiles` RENAME TO `leaderboard_profiles`",
      "CREATE UNIQUE INDEX `idx_leaderboard_profiles_display_name` ON `leaderboard_profiles` (`display_name`)",
      `CREATE TABLE \`__new_game_results\` (
        \`id\` text PRIMARY KEY NOT NULL,
        \`user_id\` text NOT NULL,
        \`won\` integer NOT NULL,
        \`player_side\` text NOT NULL,
        \`difficulty\` text NOT NULL,
        \`duration_seconds\` integer NOT NULL,
        \`move_count\` integer NOT NULL,
        \`played_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
        CONSTRAINT "game_results_won_check" CHECK(\`won\` IN (0, 1)),
        CONSTRAINT "game_results_player_side_check" CHECK(\`player_side\` IN ('attackers', 'defenders')),
        CONSTRAINT "game_results_difficulty_check" CHECK(\`difficulty\` IN ('thrall', 'karl', 'jarl')),
        CONSTRAINT "game_results_duration_check" CHECK(\`duration_seconds\` >= 0),
        CONSTRAINT "game_results_move_count_check" CHECK(\`move_count\` >= 0),
        FOREIGN KEY (\`user_id\`) REFERENCES \`leaderboard_profiles\`(\`user_id\`) ON UPDATE no action ON DELETE cascade
      )`,
      "INSERT INTO `__new_game_results` SELECT * FROM `game_results`",
      "DROP TABLE `game_results`",
      "ALTER TABLE `__new_game_results` RENAME TO `game_results`",
      "CREATE INDEX `idx_game_results_user_id` ON `game_results` (`user_id`)",
      "PRAGMA foreign_keys = ON",
    ],
  },
];

export const phase6Migrations = [
  ...phase5Migrations,
  {
    name: "0003_phase6_leaderboard",
    queries: [
      "CREATE INDEX IF NOT EXISTS idx_game_results_user_won ON game_results (user_id, won)",
      // Note: backfill UPDATE deliberately omitted — test rows use explicit display names.
    ],
  },
];

export const phase8Migrations = [
  ...phase6Migrations,
  {
    name: "0004_phase8_admin",
    queries: [
      "ALTER TABLE leaderboard_profiles ADD COLUMN is_banned INTEGER NOT NULL DEFAULT 0 CHECK (is_banned IN (0, 1))",
    ],
  },
];

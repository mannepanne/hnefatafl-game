-- Phase 6: add composite index for per-user aggregate queries
CREATE INDEX IF NOT EXISTS idx_game_results_user_won
  ON game_results (user_id, won);

-- Backfill display names to viking_<6-hex> format for rows that haven't been
-- set yet (i.e. still carry the email-derived default from Phase 5).
-- randomblob(3) returns 3 random bytes; hex() encodes to 6 hex chars.
UPDATE leaderboard_profiles
  SET display_name = 'viking_' || lower(hex(randomblob(3)))
  WHERE display_name NOT LIKE 'viking_%';

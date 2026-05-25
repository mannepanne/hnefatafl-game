-- Phase 8: add is_banned flag to leaderboard_profiles
ALTER TABLE leaderboard_profiles
  ADD COLUMN is_banned INTEGER NOT NULL DEFAULT 0
  CHECK (is_banned IN (0, 1));

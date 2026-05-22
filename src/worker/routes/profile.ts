// ABOUT: /api/profile endpoints — authenticated profile reads, updates, and deletion.
// ABOUT: Route order is critical: /me routes must precede /:displayName to avoid capture.

import { Hono } from "hono";
import { setCookie } from "hono/cookie";
import { z } from "zod/v4";
import { sessionCookieOptions } from "../auth/session.js";

const COOKIE_NAME = "hs";
const DISPLAY_NAME_RE = /^[a-zA-Z0-9_-]{1,30}$/;
const RESERVED_NAMES = new Set(["me", "admin", "api", "auth", "leaderboard", "profile", "system"]);
const SYSTEM_NAME_RE = /^viking_[0-9a-f]{6}$/i;

const patchSchema = z.object({
  displayName: z.string().optional(),
  isPublic: z.boolean().optional(),
});

export const profile = new Hono<{ Bindings: Env }>();

// ─── Aggregate helper ────────────────────────────────────────────────────────

type AggRow = {
  difficulty: "thrall" | "karl" | "jarl";
  player_side: "attackers" | "defenders";
  won: number;
  n: number;
  min_duration: number | null;
};

type StatsBucket = {
  wins: number;
  losses: number;
  attackerWins: number;
  attackerLosses: number;
  defenderWins: number;
  defenderLosses: number;
};

function emptyBucket(): StatsBucket {
  return { wins: 0, losses: 0, attackerWins: 0, attackerLosses: 0, defenderWins: 0, defenderLosses: 0 };
}

function buildStats(aggRows: AggRow[]): {
  stats: { total: StatsBucket; thrall: StatsBucket; karl: StatsBucket; jarl: StatsBucket };
  bestDifficulty: "thrall" | "karl" | "jarl" | null;
  bestTimeSec: number | null;
} {
  const buckets: Record<string, StatsBucket> = {
    total: emptyBucket(),
    thrall: emptyBucket(),
    karl: emptyBucket(),
    jarl: emptyBucket(),
  };
  let bestTimeSec: number | null = null;

  for (const row of aggRows) {
    const diff = row.difficulty;
    const side = row.player_side;
    const isWin = row.won === 1;
    const count = row.n;

    if (isWin) {
      buckets.total!.wins += count;
      buckets[diff]!.wins += count;
      if (side === "attackers") {
        buckets.total!.attackerWins += count;
        buckets[diff]!.attackerWins += count;
      } else {
        buckets.total!.defenderWins += count;
        buckets[diff]!.defenderWins += count;
      }
      if (row.min_duration !== null) {
        bestTimeSec = bestTimeSec === null ? row.min_duration : Math.min(bestTimeSec, row.min_duration);
      }
    } else {
      buckets.total!.losses += count;
      buckets[diff]!.losses += count;
      if (side === "attackers") {
        buckets.total!.attackerLosses += count;
        buckets[diff]!.attackerLosses += count;
      } else {
        buckets.total!.defenderLosses += count;
        buckets[diff]!.defenderLosses += count;
      }
    }
  }

  // bestDifficulty: highest difficulty with ≥ 1 win (jarl > karl > thrall)
  let bestDifficulty: "thrall" | "karl" | "jarl" | null = null;
  if (buckets.jarl!.wins > 0) bestDifficulty = "jarl";
  else if (buckets.karl!.wins > 0) bestDifficulty = "karl";
  else if (buckets.thrall!.wins > 0) bestDifficulty = "thrall";

  return {
    stats: {
      total: buckets.total!,
      thrall: buckets.thrall!,
      karl: buckets.karl!,
      jarl: buckets.jarl!,
    },
    bestDifficulty,
    bestTimeSec,
  };
}

async function fetchAggRows(db: D1Database, userId: string): Promise<AggRow[]> {
  const result = await db.prepare(
    `SELECT difficulty, player_side, won,
            COUNT(*) AS n,
            MIN(CASE WHEN won = 1 THEN duration_seconds ELSE NULL END) AS min_duration
     FROM game_results
     WHERE user_id = ?
     GROUP BY difficulty, player_side, won`,
  )
    .bind(userId)
    .all<AggRow>();
  return result.results;
}

async function computeRank(db: D1Database, userWins: number): Promise<number | null> {
  const row = await db.prepare(
    `SELECT COUNT(*) AS n
     FROM leaderboard_profiles lp
     JOIN (
       SELECT user_id, COALESCE(SUM(CASE WHEN won = 1 THEN 1 ELSE 0 END), 0) AS total_wins
       FROM game_results
       GROUP BY user_id
     ) agg ON agg.user_id = lp.user_id
     WHERE lp.is_public = 1 AND agg.total_wins > ?`,
  )
    .bind(userWins)
    .first<{ n: number }>();
  return (row?.n ?? 0) + 1;
}

// ─── GET /profile/me ─────────────────────────────────────────────────────────

profile.get("/profile/me", async (c) => {
  const user = c.var.user;
  if (!user) return c.json({ error: "unauthenticated" }, 401);

  const profileRow = await c.env.DB.prepare(
    "SELECT email, display_name, is_public, is_admin FROM leaderboard_profiles WHERE user_id = ?",
  )
    .bind(user.userId)
    .first<{ email: string; display_name: string; is_public: number; is_admin: number }>();

  if (!profileRow) return c.json({ error: "not_found" }, 404);

  const aggRows = await fetchAggRows(c.env.DB, user.userId);
  const { stats, bestDifficulty, bestTimeSec } = buildStats(aggRows);

  const isPublic = profileRow.is_public === 1;
  let rank: number | null = null;
  if (isPublic) {
    rank = await computeRank(c.env.DB, stats.total.wins);
  }

  return c.json({
    userId: user.userId,
    displayName: profileRow.display_name,
    email: profileRow.email,
    isPublic,
    isAdmin: profileRow.is_admin === 1,
    rank,
    bestTimeSec,
    bestDifficulty,
    stats,
  });
});

// ─── GET /profile/me/recent-games ─────────────────────────────────────────────

profile.get("/profile/me/recent-games", async (c) => {
  const user = c.var.user;
  if (!user) return c.json({ error: "unauthenticated" }, 401);

  type GameRow = {
    id: string;
    won: number;
    player_side: string;
    difficulty: string;
    duration_seconds: number;
    move_count: number;
    played_at: string;
  };

  const result = await c.env.DB.prepare(
    `SELECT id, won, player_side, difficulty, duration_seconds, move_count, played_at
     FROM game_results
     WHERE user_id = ?
     ORDER BY played_at DESC
     LIMIT 10`,
  )
    .bind(user.userId)
    .all<GameRow>();

  const games = result.results.map((row) => ({
    id: row.id,
    won: row.won === 1,
    playerSide: row.player_side,
    difficulty: row.difficulty,
    durationSeconds: row.duration_seconds,
    moveCount: row.move_count,
    playedAt: row.played_at,
  }));

  return c.json({ games });
});

// ─── PATCH /profile/me ────────────────────────────────────────────────────────

profile.patch("/profile/me", async (c) => {
  const user = c.var.user;
  if (!user) return c.json({ error: "unauthenticated" }, 401);

  let body: z.infer<typeof patchSchema>;
  try {
    body = patchSchema.parse(await c.req.json());
  } catch {
    return c.json({ error: "invalid_request" }, 400);
  }

  if (body.displayName !== undefined) {
    if (
      !DISPLAY_NAME_RE.test(body.displayName) ||
      RESERVED_NAMES.has(body.displayName.toLowerCase()) ||
      SYSTEM_NAME_RE.test(body.displayName)
    ) {
      return c.json({ error: "invalid_display_name" }, 400);
    }
  }

  // Build SET clause dynamically from provided fields
  const sets: string[] = [];
  const binds: (string | number)[] = [];

  if (body.displayName !== undefined) {
    sets.push("display_name = ?");
    binds.push(body.displayName);
  }
  if (body.isPublic !== undefined) {
    sets.push("is_public = ?");
    binds.push(body.isPublic ? 1 : 0);
  }

  if (sets.length === 0) {
    return c.json({ error: "no_fields" }, 400);
  }

  sets.push("updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')");
  binds.push(user.userId);

  try {
    await c.env.DB.prepare(
      `UPDATE leaderboard_profiles SET ${sets.join(", ")} WHERE user_id = ?`,
    )
      .bind(...binds)
      .run();
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (msg.includes("UNIQUE constraint failed: leaderboard_profiles.display_name")) {
      return c.json({ error: "display_name_taken" }, 409);
    }
    throw e;
  }

  // Return updated profile (same shape as GET /profile/me)
  const profileRow = await c.env.DB.prepare(
    "SELECT email, display_name, is_public, is_admin FROM leaderboard_profiles WHERE user_id = ?",
  )
    .bind(user.userId)
    .first<{ email: string; display_name: string; is_public: number; is_admin: number }>();

  const aggRows = await fetchAggRows(c.env.DB, user.userId);
  const { stats, bestDifficulty, bestTimeSec } = buildStats(aggRows);
  const isPublic = profileRow!.is_public === 1;
  const rank = isPublic ? await computeRank(c.env.DB, stats.total.wins) : null;

  return c.json({
    userId: user.userId,
    displayName: profileRow!.display_name,
    email: profileRow!.email,
    isPublic,
    isAdmin: profileRow!.is_admin === 1,
    rank,
    bestTimeSec,
    bestDifficulty,
    stats,
  });
});

// ─── DELETE /profile/me ───────────────────────────────────────────────────────

profile.delete("/profile/me", async (c) => {
  const user = c.var.user;
  if (!user) return c.json({ error: "unauthenticated" }, 401);

  await c.env.DB.batch([
    c.env.DB.prepare("PRAGMA foreign_keys = ON"),
    c.env.DB.prepare("DELETE FROM leaderboard_profiles WHERE user_id = ?").bind(user.userId),
  ]);

  const secure = new URL(c.req.url).protocol === "https:";
  setCookie(c, COOKIE_NAME, "", sessionCookieOptions(secure, 0));

  return c.json({ ok: true });
});

// ─── GET /profile/:displayName ────────────────────────────────────────────────
// IMPORTANT: registered last — must not capture /me routes above.

profile.get("/profile/:displayName", async (c) => {
  const user = c.var.user;
  if (!user) return c.json({ error: "unauthenticated" }, 401);

  const displayName = c.req.param("displayName");

  type ProfileRow = {
    user_id: string;
    display_name: string;
    is_public: number;
  };

  const profileRow = await c.env.DB.prepare(
    "SELECT user_id, display_name, is_public FROM leaderboard_profiles WHERE display_name = ? AND is_public = 1",
  )
    .bind(displayName)
    .first<ProfileRow>();

  // Return 404 for both missing and private profiles (prevents enumeration)
  if (!profileRow) return c.json({ error: "not_found" }, 404);

  const aggRows = await fetchAggRows(c.env.DB, profileRow.user_id);
  const { stats, bestDifficulty, bestTimeSec } = buildStats(aggRows);

  return c.json({
    userId: profileRow.user_id,
    displayName: profileRow.display_name,
    isPublic: true,
    bestTimeSec,
    bestDifficulty,
    stats,
  });
});

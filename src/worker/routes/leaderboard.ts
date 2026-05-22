// ABOUT: GET /api/leaderboard — anonymous, edge-cached 60 s via Cloudflare Cache API.
// ABOUT: Returns top-100 public profiles ordered by wins DESC, display_name ASC.

import { Hono } from "hono";

export const leaderboard = new Hono<{ Bindings: Env }>();

leaderboard.get("/leaderboard", async (c) => {
  const cache = (caches as unknown as { default: Cache }).default;
  const cacheKey = new Request(c.req.url);

  const cached = await cache.match(cacheKey);
  if (cached) return cached;

  type LeaderboardRow = {
    user_id: string;
    display_name: string;
    total_wins: number;
    total_losses: number;
    best_difficulty: string | null;
    best_time_sec: number | null;
  };

  const rows = await c.env.DB.prepare(
    `SELECT
       lp.user_id,
       lp.display_name,
       COALESCE(SUM(CASE WHEN gr.won = 1 THEN 1 ELSE 0 END), 0)  AS total_wins,
       COALESCE(SUM(CASE WHEN gr.won = 0 THEN 1 ELSE 0 END), 0)  AS total_losses,
       CASE
         WHEN SUM(CASE WHEN gr.won = 1 AND gr.difficulty = 'jarl'  THEN 1 ELSE 0 END) > 0 THEN 'jarl'
         WHEN SUM(CASE WHEN gr.won = 1 AND gr.difficulty = 'karl'  THEN 1 ELSE 0 END) > 0 THEN 'karl'
         WHEN SUM(CASE WHEN gr.won = 1 AND gr.difficulty = 'thrall' THEN 1 ELSE 0 END) > 0 THEN 'thrall'
         ELSE NULL
       END AS best_difficulty,
       MIN(CASE WHEN gr.won = 1 THEN gr.duration_seconds ELSE NULL END) AS best_time_sec
     FROM leaderboard_profiles lp
     LEFT JOIN game_results gr ON gr.user_id = lp.user_id
     WHERE lp.is_public = 1
     GROUP BY lp.user_id, lp.display_name
     ORDER BY total_wins DESC, lp.display_name ASC
     LIMIT 100`,
  ).all<LeaderboardRow>();

  const ranked = rows.results.map((row, index) => ({
    rank: index + 1,
    userId: row.user_id,
    displayName: row.display_name,
    totalWins: row.total_wins,
    totalLosses: row.total_losses,
    bestDifficulty: row.best_difficulty ?? null,
    bestTimeSec: row.best_time_sec ?? null,
  }));

  const response = new Response(JSON.stringify({ rows: ranked }), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=UTF-8",
      "Cache-Control": "public, max-age=60",
    },
  });

  await cache.put(cacheKey, response.clone());

  return response;
});

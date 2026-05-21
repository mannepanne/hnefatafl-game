// ABOUT: POST /api/games — records an authenticated game result to D1.
// ABOUT: Uses db.batch() to atomically insert game_results and increment site_stats.

import { Hono } from "hono";
import { z } from "zod/v4";

const gameSchema = z.object({
  playerSide: z.enum(["attackers", "defenders"]),
  winnerSide: z.enum(["attackers", "defenders"]),
  difficulty: z.enum(["thrall", "karl", "jarl"]),
  durationSeconds: z.int().min(0).max(86400),
  moveCount: z.int().min(0).max(10000),
});

export const games = new Hono<{ Bindings: Env }>();

games.post("/games", async (c) => {
  const user = c.var.user;
  if (!user) return c.json({ error: "unauthenticated" }, 401);

  let body: z.infer<typeof gameSchema>;
  try {
    body = gameSchema.parse(await c.req.json());
  } catch {
    return c.json({ error: "invalid_request" }, 400);
  }

  const won = body.playerSide === body.winnerSide ? 1 : 0;
  const id = crypto.randomUUID();

  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO game_results (id, user_id, won, player_side, difficulty, duration_seconds, move_count)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).bind(id, user.userId, won, body.playerSide, body.difficulty, body.durationSeconds, body.moveCount),
    c.env.DB.prepare(
      "UPDATE site_stats SET total_registered_games = total_registered_games + 1, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = 1",
    ),
  ]);

  return c.json({ ok: true }, 201);
});

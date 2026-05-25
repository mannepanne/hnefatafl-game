// ABOUT: Admin API routes — stats, user list, export, patch, delete.
// ABOUT: All routes gated by requireAdmin middleware (session + is_admin = 1 check).

import { Hono } from "hono";
import { requireAdmin } from "../middleware/admin.js";
import { z } from "zod/v4";

const patchUserSchema = z.object({
  displayName: z.string().min(1).max(32).optional(),
  isPublic: z.boolean().optional(),
  isBanned: z.boolean().optional(),
});

export const admin = new Hono<{ Bindings: Env }>();

admin.use("/admin/*", requireAdmin());

admin.get("/admin/stats", async (c) => {
  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();

  const [totalUsers, totalGames, recentSignups] = await Promise.all([
    c.env.DB.prepare("SELECT COUNT(*) AS count FROM leaderboard_profiles")
      .first<{ count: number }>(),
    c.env.DB.prepare("SELECT COUNT(*) AS count FROM game_results")
      .first<{ count: number }>(),
    c.env.DB.prepare(
      "SELECT COUNT(*) AS count FROM leaderboard_profiles WHERE created_at >= ?",
    )
      .bind(thirtyDaysAgo)
      .first<{ count: number }>(),
  ]);

  return c.json({
    totalUsers: totalUsers?.count ?? 0,
    totalGames: totalGames?.count ?? 0,
    recentSignups: recentSignups?.count ?? 0,
  });
});

admin.get("/admin/users", async (c) => {
  const search = c.req.query("search")?.trim() ?? "";

  let rows: {
    user_id: string;
    email: string;
    display_name: string;
    is_public: number;
    is_admin: number;
    is_banned: number;
    created_at: string;
    game_count: number;
  }[];

  if (search) {
    const pattern = `%${search}%`;
    const result = await c.env.DB.prepare(
      `SELECT lp.user_id, lp.email, lp.display_name, lp.is_public, lp.is_admin, lp.is_banned, lp.created_at,
              COUNT(gr.id) AS game_count
       FROM leaderboard_profiles lp
       LEFT JOIN game_results gr ON gr.user_id = lp.user_id
       WHERE lp.email LIKE ? OR lp.display_name LIKE ?
       GROUP BY lp.user_id
       ORDER BY lp.created_at DESC`,
    )
      .bind(pattern, pattern)
      .all<{
        user_id: string;
        email: string;
        display_name: string;
        is_public: number;
        is_admin: number;
        is_banned: number;
        created_at: string;
        game_count: number;
      }>();
    rows = result.results;
  } else {
    const result = await c.env.DB.prepare(
      `SELECT lp.user_id, lp.email, lp.display_name, lp.is_public, lp.is_admin, lp.is_banned, lp.created_at,
              COUNT(gr.id) AS game_count
       FROM leaderboard_profiles lp
       LEFT JOIN game_results gr ON gr.user_id = lp.user_id
       GROUP BY lp.user_id
       ORDER BY lp.created_at DESC`,
    ).all<{
      user_id: string;
      email: string;
      display_name: string;
      is_public: number;
      is_admin: number;
      is_banned: number;
      created_at: string;
      game_count: number;
    }>();
    rows = result.results;
  }

  const users = rows.map((r) => ({
    userId: r.user_id,
    email: r.email,
    displayName: r.display_name,
    isPublic: r.is_public === 1,
    isAdmin: r.is_admin === 1,
    isBanned: r.is_banned === 1,
    createdAt: r.created_at,
    gameCount: r.game_count,
  }));

  return c.json({ users });
});

admin.get("/admin/users/:id/export", async (c) => {
  const targetId = c.req.param("id");

  const profile = await c.env.DB.prepare(
    "SELECT user_id, email, display_name, is_public, is_admin, is_banned, created_at, updated_at FROM leaderboard_profiles WHERE user_id = ?",
  )
    .bind(targetId)
    .first<{
      user_id: string;
      email: string;
      display_name: string;
      is_public: number;
      is_admin: number;
      is_banned: number;
      created_at: string;
      updated_at: string;
    }>();

  if (!profile) {
    return c.json({ error: "not_found" }, 404);
  }

  const games = await c.env.DB.prepare(
    "SELECT id, won, player_side, difficulty, duration_seconds, move_count, played_at FROM game_results WHERE user_id = ? ORDER BY played_at DESC",
  )
    .bind(targetId)
    .all<{
      id: string;
      won: number;
      player_side: string;
      difficulty: string;
      duration_seconds: number;
      move_count: number;
      played_at: string;
    }>();

  const data = {
    profile: {
      userId: profile.user_id,
      email: profile.email,
      displayName: profile.display_name,
      isPublic: profile.is_public === 1,
      isAdmin: profile.is_admin === 1,
      isBanned: profile.is_banned === 1,
      createdAt: profile.created_at,
      updatedAt: profile.updated_at,
    },
    gameResults: games.results.map((g) => ({
      id: g.id,
      won: g.won === 1,
      playerSide: g.player_side,
      difficulty: g.difficulty,
      durationSeconds: g.duration_seconds,
      moveCount: g.move_count,
      playedAt: g.played_at,
    })),
  };

  const filename = `user-${profile.display_name}.json`;
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
});

admin.patch("/admin/users/:id", async (c) => {
  const adminId = c.var.adminProfile.userId;
  const targetId = c.req.param("id");

  if (targetId === adminId) {
    return c.json({ error: "cannot_modify_self" }, 400);
  }

  let raw: Record<string, unknown>;
  let body: z.infer<typeof patchUserSchema>;
  try {
    raw = (await c.req.json()) as Record<string, unknown>;
    body = patchUserSchema.parse(raw);
  } catch {
    return c.json({ error: "invalid_request" }, 400);
  }

  if ("isAdmin" in raw) {
    return c.json({ error: "cannot_modify_admin_flag" }, 400);
  }

  const fields: string[] = [];
  const binds: (string | number)[] = [];

  if (body.displayName !== undefined) {
    fields.push("display_name = ?");
    binds.push(body.displayName);
  }
  if (body.isPublic !== undefined) {
    fields.push("is_public = ?");
    binds.push(body.isPublic ? 1 : 0);
  }
  if (body.isBanned !== undefined) {
    fields.push("is_banned = ?");
    binds.push(body.isBanned ? 1 : 0);
  }

  if (fields.length === 0) {
    return c.json({ error: "no_fields" }, 400);
  }

  fields.push("updated_at = (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))");
  binds.push(targetId);

  try {
    const result = await c.env.DB.prepare(
      `UPDATE leaderboard_profiles SET ${fields.join(", ")} WHERE user_id = ?`,
    )
      .bind(...binds)
      .run();

    if (result.meta.changes === 0) {
      return c.json({ error: "not_found" }, 404);
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (msg.includes("UNIQUE constraint failed: leaderboard_profiles.display_name")) {
      return c.json({ error: "display_name_taken" }, 409);
    }
    throw e;
  }

  return c.json({ ok: true });
});

admin.delete("/admin/users/:id", async (c) => {
  const adminId = c.var.adminProfile.userId;
  const targetId = c.req.param("id");

  if (targetId === adminId) {
    return c.json({ error: "cannot_delete_self" }, 400);
  }

  const target = await c.env.DB.prepare(
    "SELECT is_admin FROM leaderboard_profiles WHERE user_id = ?",
  )
    .bind(targetId)
    .first<{ is_admin: number }>();

  if (!target) {
    return c.json({ error: "not_found" }, 404);
  }

  if (target.is_admin === 1) {
    return c.json({ error: "cannot_delete_admin" }, 400);
  }

  await c.env.DB.prepare("DELETE FROM leaderboard_profiles WHERE user_id = ?")
    .bind(targetId)
    .run();

  return c.json({ ok: true });
});

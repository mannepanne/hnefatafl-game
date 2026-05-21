// ABOUT: DELETE /api/profile/me — hard-deletes the authenticated user's account.
// ABOUT: Enables PRAGMA foreign_keys so game_results cascade-delete with the profile row.

import { Hono } from "hono";

export const profile = new Hono<{ Bindings: Env }>();

profile.delete("/profile/me", async (c) => {
  const user = c.var.user;
  if (!user) return c.json({ error: "unauthenticated" }, 401);

  await c.env.DB.batch([
    c.env.DB.prepare("PRAGMA foreign_keys = ON"),
    c.env.DB.prepare("DELETE FROM leaderboard_profiles WHERE user_id = ?").bind(user.userId),
  ]);

  return c.json({ ok: true });
});

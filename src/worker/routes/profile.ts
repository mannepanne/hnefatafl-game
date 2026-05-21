// ABOUT: DELETE /api/profile/me — hard-deletes the authenticated user's account.
// ABOUT: Enables PRAGMA foreign_keys so game_results cascade-delete with the profile row.

import { Hono } from "hono";
import { setCookie } from "hono/cookie";
import { sessionCookieOptions } from "../auth/session.js";

const COOKIE_NAME = "hs";

export const profile = new Hono<{ Bindings: Env }>();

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

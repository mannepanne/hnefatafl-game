// ABOUT: requireAdmin middleware — gates routes behind session + is_admin check.
// ABOUT: Attaches the admin's userId to context as adminProfile for downstream handlers.

import type { MiddlewareHandler } from "hono";

declare module "hono" {
  interface ContextVariableMap {
    adminProfile: { userId: string };
  }
}

export function requireAdmin(): MiddlewareHandler<{ Bindings: Env }> {
  return async (c, next) => {
    const user = c.var.user;
    if (!user) {
      return c.json({ error: "forbidden" }, 403);
    }

    const row = await c.env.DB.prepare(
      "SELECT is_admin FROM leaderboard_profiles WHERE user_id = ?",
    )
      .bind(user.userId)
      .first<{ is_admin: number }>();

    if (!row || row.is_admin !== 1) {
      return c.json({ error: "forbidden" }, 403);
    }

    c.set("adminProfile", { userId: user.userId });
    return next();
  };
}

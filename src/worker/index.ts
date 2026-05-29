// ABOUT: Worker entry. Mounts the Hono API under /api/* and falls through
// ABOUT: to the static-asset binding (ASSETS) for everything else.

import { Hono } from "hono";
import { health } from "./routes/health";
import { stats } from "./routes/stats";
import { auth } from "./routes/auth";
import { games } from "./routes/games";
import { profile } from "./routes/profile";
import { admin } from "./routes/admin";
import { leaderboard } from "./routes/leaderboard";
import { contact } from "./routes/contact";
import { csrfMiddleware } from "./middleware/csrf";
import { sessionMiddleware } from "./middleware/session";
import { withSecurityHeaders } from "./middleware/security-headers";
import type { SessionUser } from "./middleware/session";

type Variables = { user: SessionUser | null };

// leaderboard and contact have no CSRF/session middleware — must be mounted
// before the api subrouter. leaderboard: avoids Set-Cookie (Cloudflare caching).
// contact: uses Turnstile for anti-abuse instead of CSRF.
const app = new Hono<{ Bindings: Env }>();
app.route("/api", leaderboard);
app.route("/api", contact);

const api = new Hono<{ Bindings: Env; Variables: Variables }>();
api.use("*", sessionMiddleware());
api.use("*", (c, next) => csrfMiddleware(c.env.APP_URL)(c, next));
api.route("/", health);
api.route("/", stats);
api.route("/", auth);
api.route("/", games);
api.route("/", profile);
api.route("/", admin);

app.route("/api", api);
app.notFound((c) => c.json({ error: "not_found" }, 404));

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const res = url.pathname.startsWith("/api/")
      ? await app.fetch(request, env, ctx)
      : await env.ASSETS.fetch(request);
    return withSecurityHeaders(res);
  },
} satisfies ExportedHandler<Env>;

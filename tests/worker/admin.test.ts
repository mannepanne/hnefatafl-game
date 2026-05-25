// ABOUT: Integration tests for admin middleware and admin API routes.
// ABOUT: Covers requireAdmin gate, stats, user list, export, patch, delete.

import { SELF, env, applyD1Migrations } from "cloudflare:test";
import { describe, it, expect, beforeAll, beforeEach } from "vitest";
import { phase8Migrations } from "../helpers/migrations";
import { createSession } from "@/worker/auth/session";

const BASE = "https://example.com";

const ADMIN_ID = "admin-user-001";
const ADMIN_EMAIL = "admin@test.example.com";
const ADMIN_NAME = "admin_viking";

const USER_ID = "regular-user-001";
const USER_EMAIL = "user@test.example.com";
const USER_NAME = "regular_viking";

const USER2_ID = "regular-user-002";
const USER2_EMAIL = "user2@test.example.com";
const USER2_NAME = "second_viking";

async function makeSessionCookie(userId: string): Promise<string> {
  const secret = (env as unknown as { SESSION_SECRET: string }).SESSION_SECRET;
  const token = await createSession(userId, secret);
  return `hs=${token}`;
}

async function adminGet(path: string, userId = ADMIN_ID): Promise<Response> {
  const cookie = await makeSessionCookie(userId);
  return SELF.fetch(`${BASE}/api${path}`, { headers: { Cookie: cookie } });
}

async function adminPatch(
  path: string,
  body: Record<string, unknown>,
  userId = ADMIN_ID,
): Promise<Response> {
  const cookie = await makeSessionCookie(userId);
  return SELF.fetch(`${BASE}/api${path}`, {
    method: "PATCH",
    headers: { Cookie: cookie, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function adminDelete(path: string, userId = ADMIN_ID): Promise<Response> {
  const cookie = await makeSessionCookie(userId);
  return SELF.fetch(`${BASE}/api${path}`, {
    method: "DELETE",
    headers: { Cookie: cookie },
  });
}

async function seedProfile(
  userId: string,
  email: string,
  displayName: string,
  isAdmin: 0 | 1 = 0,
  isBanned: 0 | 1 = 0,
  isPublic: 0 | 1 = 0,
) {
  await env.DB.prepare(
    "INSERT OR IGNORE INTO leaderboard_profiles (user_id, email, display_name, is_admin, is_banned, is_public) VALUES (?, ?, ?, ?, ?, ?)",
  )
    .bind(userId, email, displayName, isAdmin, isBanned, isPublic)
    .run();
}

async function seedGameResult(userId: string) {
  await env.DB.prepare(
    `INSERT INTO game_results (id, user_id, won, player_side, difficulty, duration_seconds, move_count)
     VALUES (?, ?, 1, 'defenders', 'karl', 120, 30)`,
  )
    .bind(`game-${Math.random().toString(36).slice(2)}`, userId)
    .run();
}

async function clearProfiles() {
  await env.DB.prepare("DELETE FROM game_results").run();
  await env.DB.prepare("DELETE FROM leaderboard_profiles").run();
}

// ─── requireAdmin middleware ─────────────────────────────────────────────────

describe("requireAdmin middleware", () => {
  beforeAll(async () => {
    await applyD1Migrations(env.DB, phase8Migrations);
  });

  beforeEach(async () => {
    await clearProfiles();
    await seedProfile(ADMIN_ID, ADMIN_EMAIL, ADMIN_NAME, 1);
    await seedProfile(USER_ID, USER_EMAIL, USER_NAME, 0);
  });

  it("returns 403 when unauthenticated", async () => {
    const res = await SELF.fetch(`${BASE}/api/admin/stats`);
    expect(res.status).toBe(403);
    const body = (await res.json()) as { error: string };
    expect(body.error).toBe("forbidden");
  });

  it("returns 403 when authenticated but not admin", async () => {
    const res = await adminGet("/admin/stats", USER_ID);
    expect(res.status).toBe(403);
    const body = (await res.json()) as { error: string };
    expect(body.error).toBe("forbidden");
  });

  it("passes through when authenticated and is_admin = 1", async () => {
    const res = await adminGet("/admin/stats");
    expect(res.status).toBe(200);
  });
});

// ─── GET /api/admin/stats ────────────────────────────────────────────────────

describe("GET /api/admin/stats", () => {
  beforeAll(async () => {
    await applyD1Migrations(env.DB, phase8Migrations);
  });

  beforeEach(async () => {
    await clearProfiles();
    await seedProfile(ADMIN_ID, ADMIN_EMAIL, ADMIN_NAME, 1);
    await seedProfile(USER_ID, USER_EMAIL, USER_NAME, 0);
    await seedProfile(USER2_ID, USER2_EMAIL, USER2_NAME, 0);
    await seedGameResult(USER_ID);
    await seedGameResult(USER_ID);
    await seedGameResult(USER2_ID);
  });

  it("returns correct total users and games", async () => {
    const res = await adminGet("/admin/stats");
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      totalUsers: number;
      totalGames: number;
      recentSignups: number;
    };
    expect(body.totalUsers).toBe(3);
    expect(body.totalGames).toBe(3);
  });

  it("counts recent signups (last 30 days) correctly", async () => {
    // Seed one profile with created_at older than 30 days (must NOT count)
    const oldId = "old-user-001";
    const pastDate = new Date(Date.now() - 31 * 24 * 60 * 60 * 1000).toISOString();
    await env.DB.prepare(
      "INSERT INTO leaderboard_profiles (user_id, email, display_name, created_at, updated_at) VALUES (?, ?, ?, ?, ?)",
    )
      .bind(oldId, "old@test.example.com", "old_viking", pastDate, pastDate)
      .run();

    // Seed one profile created 29 days ago (must count)
    const recentId = "recent-user-001";
    const recentDate = new Date(Date.now() - 29 * 24 * 60 * 60 * 1000).toISOString();
    await env.DB.prepare(
      "INSERT INTO leaderboard_profiles (user_id, email, display_name, created_at, updated_at) VALUES (?, ?, ?, ?, ?)",
    )
      .bind(recentId, "recent@test.example.com", "recent_viking", recentDate, recentDate)
      .run();

    const res = await adminGet("/admin/stats");
    const body = (await res.json()) as { totalUsers: number; recentSignups: number };
    // 3 from beforeEach + 1 recent = 4 recent; old profile does NOT count
    expect(body.totalUsers).toBe(5);
    expect(body.recentSignups).toBe(4);
  });
});

// ─── GET /api/admin/users ────────────────────────────────────────────────────

describe("GET /api/admin/users", () => {
  beforeAll(async () => {
    await applyD1Migrations(env.DB, phase8Migrations);
  });

  beforeEach(async () => {
    await clearProfiles();
    await seedProfile(ADMIN_ID, ADMIN_EMAIL, ADMIN_NAME, 1);
    await seedProfile(USER_ID, USER_EMAIL, USER_NAME);
    await seedProfile(USER2_ID, USER2_EMAIL, USER2_NAME);
    await seedGameResult(USER_ID);
    await seedGameResult(USER_ID);
  });

  it("returns all users with correct fields", async () => {
    const res = await adminGet("/admin/users");
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      users: {
        userId: string;
        email: string;
        displayName: string;
        isPublic: boolean;
        isAdmin: boolean;
        isBanned: boolean;
        gameCount: number;
      }[];
    };
    expect(body.users).toHaveLength(3);

    const adminUser = body.users.find((u) => u.userId === ADMIN_ID);
    expect(adminUser).toBeDefined();
    expect(adminUser!.isAdmin).toBe(true);

    const regularUser = body.users.find((u) => u.userId === USER_ID);
    expect(regularUser).toBeDefined();
    expect(regularUser!.gameCount).toBe(2);
    expect(regularUser!.isBanned).toBe(false);
  });

  it("filters by email with ?search=", async () => {
    const res = await adminGet("/admin/users?search=user%40test");
    expect(res.status).toBe(200);
    const body = (await res.json()) as { users: { userId: string }[] };
    const ids = body.users.map((u) => u.userId);
    expect(ids).toContain(USER_ID);
    expect(ids).not.toContain(ADMIN_ID);
  });

  it("filters by display name with ?search=", async () => {
    const res = await adminGet("/admin/users?search=second");
    expect(res.status).toBe(200);
    const body = (await res.json()) as { users: { userId: string }[] };
    expect(body.users).toHaveLength(1);
    expect(body.users[0]!.userId).toBe(USER2_ID);
  });

  it("returns empty array when search has no matches", async () => {
    const res = await adminGet("/admin/users?search=doesnotexist");
    expect(res.status).toBe(200);
    const body = (await res.json()) as { users: unknown[] };
    expect(body.users).toHaveLength(0);
  });
});

// ─── GET /api/admin/users/:id/export ────────────────────────────────────────

describe("GET /api/admin/users/:id/export", () => {
  beforeAll(async () => {
    await applyD1Migrations(env.DB, phase8Migrations);
  });

  beforeEach(async () => {
    await clearProfiles();
    await seedProfile(ADMIN_ID, ADMIN_EMAIL, ADMIN_NAME, 1);
    await seedProfile(USER_ID, USER_EMAIL, USER_NAME);
    await seedGameResult(USER_ID);
  });

  it("returns JSON with profile and game results", async () => {
    const res = await adminGet(`/admin/users/${USER_ID}/export`);
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toContain("application/json");
    expect(res.headers.get("Content-Disposition")).toContain("attachment");
    expect(res.headers.get("Content-Disposition")).toContain(USER_NAME);

    const body = (await res.json()) as {
      profile: { userId: string; email: string };
      gameResults: { won: boolean }[];
    };
    expect(body.profile.userId).toBe(USER_ID);
    expect(body.profile.email).toBe(USER_EMAIL);
    expect(body.gameResults).toHaveLength(1);
    expect(body.gameResults[0]!.won).toBe(true);
  });

  it("returns 404 for unknown user", async () => {
    const res = await adminGet("/admin/users/no-such-user/export");
    expect(res.status).toBe(404);
  });
});

// ─── PATCH /api/admin/users/:id ─────────────────────────────────────────────

describe("PATCH /api/admin/users/:id", () => {
  beforeAll(async () => {
    await applyD1Migrations(env.DB, phase8Migrations);
  });

  beforeEach(async () => {
    await clearProfiles();
    await seedProfile(ADMIN_ID, ADMIN_EMAIL, ADMIN_NAME, 1);
    await seedProfile(USER_ID, USER_EMAIL, USER_NAME);
  });

  it("updates isBanned to true", async () => {
    const res = await adminPatch(`/admin/users/${USER_ID}`, { isBanned: true });
    expect(res.status).toBe(200);

    const row = await env.DB.prepare("SELECT is_banned FROM leaderboard_profiles WHERE user_id = ?")
      .bind(USER_ID)
      .first<{ is_banned: number }>();
    expect(row!.is_banned).toBe(1);
  });

  it("updates displayName", async () => {
    const res = await adminPatch(`/admin/users/${USER_ID}`, { displayName: "renamed_viking" });
    expect(res.status).toBe(200);

    const row = await env.DB.prepare("SELECT display_name FROM leaderboard_profiles WHERE user_id = ?")
      .bind(USER_ID)
      .first<{ display_name: string }>();
    expect(row!.display_name).toBe("renamed_viking");
  });

  it("updates isPublic", async () => {
    const res = await adminPatch(`/admin/users/${USER_ID}`, { isPublic: true });
    expect(res.status).toBe(200);

    const row = await env.DB.prepare("SELECT is_public FROM leaderboard_profiles WHERE user_id = ?")
      .bind(USER_ID)
      .first<{ is_public: number }>();
    expect(row!.is_public).toBe(1);
  });

  it("rejects self-patch (including self-ban)", async () => {
    const res = await adminPatch(`/admin/users/${ADMIN_ID}`, { isBanned: true });
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: string };
    expect(body.error).toBe("cannot_modify_self");
  });

  it("rejects isAdmin field", async () => {
    const res = await adminPatch(`/admin/users/${USER_ID}`, { isAdmin: true });
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: string };
    expect(body.error).toBe("cannot_modify_admin_flag");
  });

  it("returns 400 when no valid fields provided", async () => {
    const res = await adminPatch(`/admin/users/${USER_ID}`, {});
    expect(res.status).toBe(400);
  });

  it("returns 404 for unknown user", async () => {
    const res = await adminPatch("/admin/users/no-such-user", { isBanned: true });
    expect(res.status).toBe(404);
  });

  it("returns 409 when display name is already taken", async () => {
    await seedProfile(USER2_ID, USER2_EMAIL, USER2_NAME);
    const res = await adminPatch(`/admin/users/${USER_ID}`, { displayName: USER2_NAME });
    expect(res.status).toBe(409);
  });
});

// ─── DELETE /api/admin/users/:id ────────────────────────────────────────────

describe("DELETE /api/admin/users/:id", () => {
  beforeAll(async () => {
    await applyD1Migrations(env.DB, phase8Migrations);
  });

  beforeEach(async () => {
    await clearProfiles();
    await seedProfile(ADMIN_ID, ADMIN_EMAIL, ADMIN_NAME, 1);
    await seedProfile(USER_ID, USER_EMAIL, USER_NAME);
    await seedProfile(USER2_ID, USER2_EMAIL, USER2_NAME, 1);
    await seedGameResult(USER_ID);
  });

  it("hard-deletes the user and cascades to game_results", async () => {
    const res = await adminDelete(`/admin/users/${USER_ID}`);
    expect(res.status).toBe(200);

    const profile = await env.DB.prepare("SELECT user_id FROM leaderboard_profiles WHERE user_id = ?")
      .bind(USER_ID)
      .first();
    expect(profile).toBeNull();

    const games = await env.DB.prepare("SELECT id FROM game_results WHERE user_id = ?")
      .bind(USER_ID)
      .all();
    expect(games.results).toHaveLength(0);
  });

  it("rejects self-delete", async () => {
    const res = await adminDelete(`/admin/users/${ADMIN_ID}`);
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: string };
    expect(body.error).toBe("cannot_delete_self");
  });

  it("rejects deleting another admin", async () => {
    const res = await adminDelete(`/admin/users/${USER2_ID}`);
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: string };
    expect(body.error).toBe("cannot_delete_admin");
  });

  it("returns 404 for unknown user", async () => {
    const res = await adminDelete("/admin/users/no-such-user");
    expect(res.status).toBe(404);
  });
});

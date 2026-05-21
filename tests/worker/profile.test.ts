// ABOUT: Integration tests for DELETE /api/profile/me — authenticated account deletion.
// ABOUT: Verifies cascade delete of game_results when leaderboard_profiles row is removed.

import { SELF, env, applyD1Migrations } from "cloudflare:test";
import { describe, it, expect, beforeAll, beforeEach } from "vitest";
import { phase5Migrations } from "../helpers/migrations";
import { createSession } from "@/worker/auth/session";

const BASE = "https://example.com";
const PROFILE_URL = `${BASE}/api/profile/me`;

const TEST_USER_ID = "test-user-profile-001";
const TEST_EMAIL = "profile@test.example.com";

async function makeSessionCookie(): Promise<string> {
  const secret = (env as unknown as { SESSION_SECRET: string }).SESSION_SECRET;
  const token = await createSession(TEST_USER_ID, secret);
  return `hs=${token}`;
}

async function deleteProfile(cookie?: string): Promise<Response> {
  const headers: Record<string, string> = {};
  if (cookie) headers["Cookie"] = cookie;
  return SELF.fetch(PROFILE_URL, { method: "DELETE", headers });
}

async function seedProfile(userId = TEST_USER_ID, email = TEST_EMAIL) {
  await env.DB.prepare(
    "INSERT OR IGNORE INTO leaderboard_profiles (user_id, email, display_name) VALUES (?, ?, ?)",
  )
    .bind(userId, email, userId.slice(0, 12))
    .run();
}

async function seedGameResult(userId = TEST_USER_ID) {
  await env.DB.prepare(
    `INSERT INTO game_results (id, user_id, won, player_side, difficulty, duration_seconds, move_count)
     VALUES (?, ?, 1, 'defenders', 'karl', 120, 30)`,
  )
    .bind(`game-${Math.random().toString(36).slice(2)}`, userId)
    .run();
}

describe("DELETE /api/profile/me", () => {
  beforeAll(async () => {
    await applyD1Migrations(env.DB, phase5Migrations);
  });

  beforeEach(async () => {
    await env.DB.prepare("DELETE FROM game_results WHERE user_id = ?").bind(TEST_USER_ID).run();
    await env.DB.prepare("DELETE FROM leaderboard_profiles WHERE user_id = ?")
      .bind(TEST_USER_ID)
      .run();
  });

  it("returns 401 when no session cookie is present", async () => {
    const res = await deleteProfile();
    expect(res.status).toBe(401);
    const body = (await res.json()) as { error: string };
    expect(body.error).toBe("unauthenticated");
  });

  it("returns 200 { ok: true } for an authenticated user", async () => {
    await seedProfile();
    const cookie = await makeSessionCookie();
    const res = await deleteProfile(cookie);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean };
    expect(body.ok).toBe(true);
  });

  it("removes the leaderboard_profiles row", async () => {
    await seedProfile();
    const cookie = await makeSessionCookie();
    await deleteProfile(cookie);

    const row = await env.DB.prepare(
      "SELECT user_id FROM leaderboard_profiles WHERE user_id = ?",
    )
      .bind(TEST_USER_ID)
      .first();

    expect(row).toBeNull();
  });

  it("cascade-deletes associated game_results rows", async () => {
    await seedProfile();
    await seedGameResult();
    await seedGameResult();

    const before = await env.DB.prepare(
      "SELECT COUNT(*) as n FROM game_results WHERE user_id = ?",
    )
      .bind(TEST_USER_ID)
      .first<{ n: number }>();
    expect(before!.n).toBe(2);

    const cookie = await makeSessionCookie();
    await deleteProfile(cookie);

    const after = await env.DB.prepare(
      "SELECT COUNT(*) as n FROM game_results WHERE user_id = ?",
    )
      .bind(TEST_USER_ID)
      .first<{ n: number }>();
    expect(after!.n).toBe(0);
  });

  it("is idempotent: returns 200 even if profile no longer exists", async () => {
    // Profile was already deleted (or never existed for this user_id)
    const cookie = await makeSessionCookie();
    const res = await deleteProfile(cookie);
    expect(res.status).toBe(200);
  });
});

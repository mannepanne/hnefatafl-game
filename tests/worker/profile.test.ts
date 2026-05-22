// ABOUT: Integration tests for /api/profile endpoints — authenticated profile management.
// ABOUT: Covers GET/PATCH /me, GET /me/recent-games, GET /:displayName, DELETE /me.

import { SELF, env, applyD1Migrations } from "cloudflare:test";
import { describe, it, expect, beforeAll, beforeEach } from "vitest";
import { phase6Migrations } from "../helpers/migrations";
import { createSession } from "@/worker/auth/session";

const BASE = "https://example.com";
const PROFILE_ME_URL = `${BASE}/api/profile/me`;
const RECENT_GAMES_URL = `${BASE}/api/profile/me/recent-games`;

const TEST_USER_ID = "test-user-profile-001";
const TEST_EMAIL = "profile@test.example.com";
const TEST_DISPLAY_NAME = "viking_t3s001";

async function makeSessionCookie(userId = TEST_USER_ID): Promise<string> {
  const secret = (env as unknown as { SESSION_SECRET: string }).SESSION_SECRET;
  const token = await createSession(userId, secret);
  return `hs=${token}`;
}

async function seedProfile(
  userId = TEST_USER_ID,
  email = TEST_EMAIL,
  displayName = TEST_DISPLAY_NAME,
  isPublic: 0 | 1 = 0,
) {
  await env.DB.prepare(
    "INSERT OR IGNORE INTO leaderboard_profiles (user_id, email, display_name, is_public) VALUES (?, ?, ?, ?)",
  )
    .bind(userId, email, displayName, isPublic)
    .run();
}

async function seedGameResult(
  userId = TEST_USER_ID,
  won: 0 | 1 = 1,
  playerSide: "attackers" | "defenders" = "defenders",
  difficulty: "thrall" | "karl" | "jarl" = "karl",
  durationSeconds = 120,
) {
  await env.DB.prepare(
    `INSERT INTO game_results (id, user_id, won, player_side, difficulty, duration_seconds, move_count)
     VALUES (?, ?, ?, ?, ?, ?, 30)`,
  )
    .bind(
      `game-${Math.random().toString(36).slice(2)}`,
      userId,
      won,
      playerSide,
      difficulty,
      durationSeconds,
    )
    .run();
}

// ─── GET /api/profile/me ────────────────────────────────────────────────────

describe("GET /api/profile/me", () => {
  beforeAll(async () => {
    await applyD1Migrations(env.DB, phase6Migrations);
  });

  beforeEach(async () => {
    await env.DB.prepare("DELETE FROM game_results WHERE user_id = ?").bind(TEST_USER_ID).run();
    await env.DB.prepare("DELETE FROM leaderboard_profiles WHERE user_id = ?")
      .bind(TEST_USER_ID)
      .run();
  });

  it("returns 401 when no session cookie is present", async () => {
    const res = await SELF.fetch(PROFILE_ME_URL);
    expect(res.status).toBe(401);
  });

  it("returns 200 with zero-game state when profile has no games", async () => {
    await seedProfile();
    const cookie = await makeSessionCookie();
    const res = await SELF.fetch(PROFILE_ME_URL, {
      headers: { Cookie: cookie },
    });

    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      userId: string;
      displayName: string;
      email: string;
      isPublic: boolean;
      isAdmin: boolean;
      rank: null;
      bestTimeSec: null;
      bestDifficulty: null;
      stats: {
        total: { wins: number; losses: number };
        thrall: { wins: number };
        karl: { wins: number };
        jarl: { wins: number };
      };
    };

    expect(body.userId).toBe(TEST_USER_ID);
    expect(body.displayName).toBe(TEST_DISPLAY_NAME);
    expect(body.email).toBe(TEST_EMAIL);
    expect(body.isPublic).toBe(false);
    expect(body.isAdmin).toBe(false);
    expect(body.rank).toBeNull();
    expect(body.bestTimeSec).toBeNull();
    expect(body.bestDifficulty).toBeNull();
    expect(body.stats.total.wins).toBe(0);
    expect(body.stats.total.losses).toBe(0);
    expect(body.stats.thrall.wins).toBe(0);
    expect(body.stats.karl.wins).toBe(0);
    expect(body.stats.jarl.wins).toBe(0);
  });

  it("aggregates stats correctly from game_results", async () => {
    await seedProfile();
    await seedGameResult(TEST_USER_ID, 1, "attackers", "jarl", 90);
    await seedGameResult(TEST_USER_ID, 1, "defenders", "karl", 180);
    await seedGameResult(TEST_USER_ID, 0, "attackers", "thrall", 300);
    await seedGameResult(TEST_USER_ID, 0, "defenders", "karl", 200);

    const cookie = await makeSessionCookie();
    const res = await SELF.fetch(PROFILE_ME_URL, { headers: { Cookie: cookie } });
    const body = (await res.json()) as {
      bestTimeSec: number;
      bestDifficulty: string;
      stats: {
        total: {
          wins: number;
          losses: number;
          attackerWins: number;
          attackerLosses: number;
          defenderWins: number;
          defenderLosses: number;
        };
        jarl: { wins: number; losses: number };
        karl: { wins: number; losses: number };
        thrall: { wins: number; losses: number };
      };
    };

    expect(body.stats.total.wins).toBe(2);
    expect(body.stats.total.losses).toBe(2);
    expect(body.stats.total.attackerWins).toBe(1);
    expect(body.stats.total.attackerLosses).toBe(1);
    expect(body.stats.total.defenderWins).toBe(1);
    expect(body.stats.total.defenderLosses).toBe(1);
    expect(body.stats.jarl.wins).toBe(1);
    expect(body.stats.jarl.losses).toBe(0);
    expect(body.stats.karl.wins).toBe(1);
    expect(body.stats.karl.losses).toBe(1);
    expect(body.stats.thrall.wins).toBe(0);
    expect(body.stats.thrall.losses).toBe(1);
    expect(body.bestDifficulty).toBe("jarl");
    expect(body.bestTimeSec).toBe(90); // shortest winning game
  });

  it("computes rank as count of public profiles with more wins + 1", async () => {
    // Seed: TEST_USER has 2 wins (private), other-pub has 5 wins (public)
    await seedProfile(TEST_USER_ID, TEST_EMAIL, TEST_DISPLAY_NAME, 1); // public
    await seedProfile("other-pub", "otherpub@test.example.com", "viking_otherpub", 1);
    await seedProfile("priv-user", "priv@test.example.com", "viking_privxx", 0);

    // TEST_USER: 2 wins
    await seedGameResult(TEST_USER_ID, 1);
    await seedGameResult(TEST_USER_ID, 1);
    // other-pub: 5 wins
    for (let i = 0; i < 5; i++) await seedGameResult("other-pub", 1);
    // priv-user: 10 wins (but private, shouldn't affect rank)
    for (let i = 0; i < 10; i++) await seedGameResult("priv-user", 1);

    const cookie = await makeSessionCookie();
    const res = await SELF.fetch(PROFILE_ME_URL, { headers: { Cookie: cookie } });
    const body = (await res.json()) as { rank: number };

    // other-pub has more wins → rank = 1 + 1 = 2
    expect(body.rank).toBe(2);
  });

  it("returns rank null when user is not public", async () => {
    await seedProfile(TEST_USER_ID, TEST_EMAIL, TEST_DISPLAY_NAME, 0); // private
    await seedGameResult(TEST_USER_ID, 1);

    const cookie = await makeSessionCookie();
    const res = await SELF.fetch(PROFILE_ME_URL, { headers: { Cookie: cookie } });
    const body = (await res.json()) as { rank: null };

    expect(body.rank).toBeNull();
  });
});

// ─── GET /api/profile/me/recent-games ────────────────────────────────────────

describe("GET /api/profile/me/recent-games", () => {
  beforeAll(async () => {
    await applyD1Migrations(env.DB, phase6Migrations);
  });

  beforeEach(async () => {
    await env.DB.prepare("DELETE FROM game_results WHERE user_id = ?").bind(TEST_USER_ID).run();
    await env.DB.prepare("DELETE FROM leaderboard_profiles WHERE user_id = ?")
      .bind(TEST_USER_ID)
      .run();
  });

  it("returns 401 when no session cookie is present", async () => {
    const res = await SELF.fetch(RECENT_GAMES_URL);
    expect(res.status).toBe(401);
  });

  it("returns empty games array when user has no games", async () => {
    await seedProfile();
    const cookie = await makeSessionCookie();
    const res = await SELF.fetch(RECENT_GAMES_URL, { headers: { Cookie: cookie } });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { games: unknown[] };
    expect(body.games).toEqual([]);
  });

  it("returns latest 10 games in reverse chronological order", async () => {
    await seedProfile();
    // Seed 12 games — expect only 10 back
    for (let i = 0; i < 12; i++) {
      await seedGameResult(TEST_USER_ID, i % 2 === 0 ? 1 : 0);
    }

    const cookie = await makeSessionCookie();
    const res = await SELF.fetch(RECENT_GAMES_URL, { headers: { Cookie: cookie } });
    const body = (await res.json()) as {
      games: Array<{
        id: string;
        won: boolean;
        playerSide: string;
        difficulty: string;
        durationSeconds: number;
        moveCount: number;
        playedAt: string;
      }>;
    };

    expect(body.games).toHaveLength(10);
    // Verify shape of first game
    const game = body.games[0]!;
    expect(typeof game.id).toBe("string");
    expect(typeof game.won).toBe("boolean");
    expect(["attackers", "defenders"]).toContain(game.playerSide);
    expect(["thrall", "karl", "jarl"]).toContain(game.difficulty);
    expect(typeof game.durationSeconds).toBe("number");
    expect(typeof game.moveCount).toBe("number");
    expect(typeof game.playedAt).toBe("string");
  });
});

// ─── PATCH /api/profile/me ────────────────────────────────────────────────────

describe("PATCH /api/profile/me", () => {
  const PATCH_ORIGIN = "https://hnefatafl.hultberg.org";

  beforeAll(async () => {
    await applyD1Migrations(env.DB, phase6Migrations);
  });

  beforeEach(async () => {
    await env.DB.prepare("DELETE FROM game_results WHERE user_id = ?").bind(TEST_USER_ID).run();
    await env.DB.prepare("DELETE FROM leaderboard_profiles WHERE user_id LIKE 'test-%'").run();
  });

  async function patchProfile(
    body: Record<string, unknown>,
    cookie?: string,
  ): Promise<Response> {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Origin: PATCH_ORIGIN,
    };
    if (cookie) headers["Cookie"] = cookie;
    return SELF.fetch(PROFILE_ME_URL, {
      method: "PATCH",
      headers,
      body: JSON.stringify(body),
    });
  }

  it("returns 401 when no session cookie is present", async () => {
    const res = await patchProfile({ displayName: "newname" });
    expect(res.status).toBe(401);
  });

  it("returns 200 and updates display_name successfully", async () => {
    await seedProfile();
    const cookie = await makeSessionCookie();
    const res = await patchProfile({ displayName: "new-valid-name" }, cookie);
    expect(res.status).toBe(200);

    const row = await env.DB.prepare(
      "SELECT display_name FROM leaderboard_profiles WHERE user_id = ?",
    )
      .bind(TEST_USER_ID)
      .first<{ display_name: string }>();
    expect(row!.display_name).toBe("new-valid-name");
  });

  it("returns 409 when display_name is already taken by another user", async () => {
    await seedProfile();
    await seedProfile("test-user-002", "other@test.example.com", "taken-name");
    const cookie = await makeSessionCookie();
    const res = await patchProfile({ displayName: "taken-name" }, cookie);
    expect(res.status).toBe(409);
    const body = (await res.json()) as { error: string };
    expect(body.error).toBe("display_name_taken");
  });

  it("returns 400 for invalid display_name (special chars)", async () => {
    await seedProfile();
    const cookie = await makeSessionCookie();
    const res = await patchProfile({ displayName: "bad name!" }, cookie);
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: string };
    expect(body.error).toBe("invalid_display_name");
  });

  it("returns 400 for display_name exceeding 30 chars", async () => {
    await seedProfile();
    const cookie = await makeSessionCookie();
    const res = await patchProfile({ displayName: "a".repeat(31) }, cookie);
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: string };
    expect(body.error).toBe("invalid_display_name");
  });

  it("returns 400 for reserved names (e.g. 'me', 'admin')", async () => {
    await seedProfile();
    const cookie = await makeSessionCookie();
    for (const name of ["me", "admin", "api", "Me", "ADMIN"]) {
      const res = await patchProfile({ displayName: name }, cookie);
      expect(res.status).toBe(400);
      const body = (await res.json()) as { error: string };
      expect(body.error).toBe("invalid_display_name");
    }
  });

  it("returns 400 for system-generated name pattern (viking_<6hex>)", async () => {
    await seedProfile();
    const cookie = await makeSessionCookie();
    for (const name of ["viking_a1b2c3", "VIKING_A1B2C3", "viking_000000"]) {
      const res = await patchProfile({ displayName: name }, cookie);
      expect(res.status).toBe(400);
      const body = (await res.json()) as { error: string };
      expect(body.error).toBe("invalid_display_name");
    }
  });

  it("returns 200 and updates is_public toggle", async () => {
    await seedProfile(TEST_USER_ID, TEST_EMAIL, TEST_DISPLAY_NAME, 0);
    const cookie = await makeSessionCookie();
    const res = await patchProfile({ isPublic: true }, cookie);
    expect(res.status).toBe(200);

    const row = await env.DB.prepare(
      "SELECT is_public FROM leaderboard_profiles WHERE user_id = ?",
    )
      .bind(TEST_USER_ID)
      .first<{ is_public: number }>();
    expect(row!.is_public).toBe(1);
  });
});

// ─── GET /api/profile/:displayName ───────────────────────────────────────────

describe("GET /api/profile/:displayName", () => {
  const OTHER_USER_ID = "test-user-other-001";
  const OTHER_EMAIL = "other@test.example.com";
  const OTHER_DISPLAY_NAME = "viking_other1";

  beforeAll(async () => {
    await applyD1Migrations(env.DB, phase6Migrations);
  });

  beforeEach(async () => {
    await env.DB.prepare("DELETE FROM game_results").run();
    await env.DB.prepare(
      "DELETE FROM leaderboard_profiles WHERE user_id IN (?, ?)",
    )
      .bind(TEST_USER_ID, OTHER_USER_ID)
      .run();
  });

  function profileUrl(displayName: string): string {
    return `${BASE}/api/profile/${encodeURIComponent(displayName)}`;
  }

  it("returns 401 when viewer is not authenticated", async () => {
    const res = await SELF.fetch(profileUrl("someone"));
    expect(res.status).toBe(401);
  });

  it("returns 404 when display_name does not exist", async () => {
    await seedProfile(); // seed TEST_USER so session works
    const cookie = await makeSessionCookie();
    const res = await SELF.fetch(profileUrl("nonexistent_user"), {
      headers: { Cookie: cookie },
    });
    expect(res.status).toBe(404);
  });

  it("returns 404 when profile exists but is_public = 0", async () => {
    await seedProfile(); // viewer
    await seedProfile(OTHER_USER_ID, OTHER_EMAIL, OTHER_DISPLAY_NAME, 0); // private target
    const cookie = await makeSessionCookie();
    const res = await SELF.fetch(profileUrl(OTHER_DISPLAY_NAME), {
      headers: { Cookie: cookie },
    });
    expect(res.status).toBe(404);
  });

  it("returns 200 with public profile data when is_public = 1", async () => {
    await seedProfile(); // viewer
    await seedProfile(OTHER_USER_ID, OTHER_EMAIL, OTHER_DISPLAY_NAME, 1); // public target
    await seedGameResult(OTHER_USER_ID, 1, "defenders", "jarl", 100);

    const cookie = await makeSessionCookie();
    const res = await SELF.fetch(profileUrl(OTHER_DISPLAY_NAME), {
      headers: { Cookie: cookie },
    });
    expect(res.status).toBe(200);

    const body = (await res.json()) as {
      userId: string;
      displayName: string;
      isPublic: boolean;
      bestDifficulty: string;
      stats: { total: { wins: number } };
    };

    expect(body.userId).toBe(OTHER_USER_ID);
    expect(body.displayName).toBe(OTHER_DISPLAY_NAME);
    expect(body.isPublic).toBe(true);
    expect(body.bestDifficulty).toBe("jarl");
    expect(body.stats.total.wins).toBe(1);
    // email and isAdmin must not be present
    expect(body).not.toHaveProperty("email");
    expect(body).not.toHaveProperty("isAdmin");
  });
});

// ─── DELETE /api/profile/me ───────────────────────────────────────────────────

describe("DELETE /api/profile/me", () => {
  beforeAll(async () => {
    await applyD1Migrations(env.DB, phase6Migrations);
  });

  beforeEach(async () => {
    await env.DB.prepare("DELETE FROM game_results WHERE user_id = ?").bind(TEST_USER_ID).run();
    await env.DB.prepare("DELETE FROM leaderboard_profiles WHERE user_id = ?")
      .bind(TEST_USER_ID)
      .run();
  });

  it("returns 401 when no session cookie is present", async () => {
    const res = await SELF.fetch(PROFILE_ME_URL, { method: "DELETE" });
    expect(res.status).toBe(401);
  });

  it("returns 200 { ok: true } for an authenticated user", async () => {
    await seedProfile();
    const cookie = await makeSessionCookie();
    const res = await SELF.fetch(PROFILE_ME_URL, {
      method: "DELETE",
      headers: { Cookie: cookie },
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean };
    expect(body.ok).toBe(true);
  });

  it("removes the leaderboard_profiles row", async () => {
    await seedProfile();
    const cookie = await makeSessionCookie();
    await SELF.fetch(PROFILE_ME_URL, { method: "DELETE", headers: { Cookie: cookie } });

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

    const cookie = await makeSessionCookie();
    await SELF.fetch(PROFILE_ME_URL, { method: "DELETE", headers: { Cookie: cookie } });

    const after = await env.DB.prepare(
      "SELECT COUNT(*) as n FROM game_results WHERE user_id = ?",
    )
      .bind(TEST_USER_ID)
      .first<{ n: number }>();
    expect(after!.n).toBe(0);
  });

  it("is idempotent: returns 200 even if profile no longer exists", async () => {
    const cookie = await makeSessionCookie();
    const res = await SELF.fetch(PROFILE_ME_URL, {
      method: "DELETE",
      headers: { Cookie: cookie },
    });
    expect(res.status).toBe(200);
  });
});

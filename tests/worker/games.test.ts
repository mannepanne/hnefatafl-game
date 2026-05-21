// ABOUT: Integration tests for POST /api/games — authenticated game result recording.
// ABOUT: Verifies game_results row insertion and site_stats increment in a single batch.

import { SELF, env, applyD1Migrations } from "cloudflare:test";
import { describe, it, expect, beforeAll, beforeEach } from "vitest";
import { phase5Migrations } from "../helpers/migrations";
import { createSession } from "@/worker/auth/session";

const BASE = "https://example.com";
const GAMES_URL = `${BASE}/api/games`;

const TEST_USER_ID = "test-user-games-001";
const TEST_EMAIL = "games@test.example.com";

async function makeSessionCookie(): Promise<string> {
  const secret = (env as unknown as { SESSION_SECRET: string }).SESSION_SECRET;
  const token = await createSession(TEST_USER_ID, secret);
  return `hs=${token}`;
}

async function postGame(
  payload: Record<string, unknown>,
  cookie?: string,
): Promise<Response> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (cookie) headers["Cookie"] = cookie;
  return SELF.fetch(GAMES_URL, {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
  });
}

const validPayload = {
  playerSide: "defenders",
  winnerSide: "defenders",
  difficulty: "karl",
  durationSeconds: 300,
  moveCount: 42,
};

describe("POST /api/games", () => {
  beforeAll(async () => {
    await applyD1Migrations(env.DB, phase5Migrations);
  });

  beforeEach(async () => {
    await env.DB.prepare("DELETE FROM game_results WHERE user_id = ?").bind(TEST_USER_ID).run();
    await env.DB.prepare("DELETE FROM leaderboard_profiles WHERE user_id = ?")
      .bind(TEST_USER_ID)
      .run();
    await env.DB.prepare(
      "INSERT INTO leaderboard_profiles (user_id, email, display_name) VALUES (?, ?, ?)",
    )
      .bind(TEST_USER_ID, TEST_EMAIL, "gamestest")
      .run();
    await env.DB.prepare(
      "UPDATE site_stats SET total_registered_games = 0 WHERE id = 1",
    ).run();
  });

  it("returns 401 when no session cookie is present", async () => {
    const res = await postGame(validPayload);
    expect(res.status).toBe(401);
    const body = (await res.json()) as { error: string };
    expect(body.error).toBe("unauthenticated");
  });

  it("returns 400 for an invalid payload (missing fields)", async () => {
    const cookie = await makeSessionCookie();
    const res = await postGame({ playerSide: "defenders" }, cookie);
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: string };
    expect(body.error).toBe("invalid_request");
  });

  it("returns 400 for invalid playerSide value", async () => {
    const cookie = await makeSessionCookie();
    const res = await postGame({ ...validPayload, playerSide: "neutral" }, cookie);
    expect(res.status).toBe(400);
  });

  it("returns 400 for negative durationSeconds", async () => {
    const cookie = await makeSessionCookie();
    const res = await postGame({ ...validPayload, durationSeconds: -1 }, cookie);
    expect(res.status).toBe(400);
  });

  it("returns 201 { ok: true } for a valid authenticated game", async () => {
    const cookie = await makeSessionCookie();
    const res = await postGame(validPayload, cookie);
    expect(res.status).toBe(201);
    const body = (await res.json()) as { ok: boolean };
    expect(body.ok).toBe(true);
  });

  it("inserts a game_results row with correct values", async () => {
    const cookie = await makeSessionCookie();
    await postGame(validPayload, cookie);

    const row = await env.DB.prepare(
      "SELECT * FROM game_results WHERE user_id = ?",
    )
      .bind(TEST_USER_ID)
      .first<{
        user_id: string;
        won: number;
        player_side: string;
        difficulty: string;
        duration_seconds: number;
        move_count: number;
      }>();

    expect(row).not.toBeNull();
    expect(row!.user_id).toBe(TEST_USER_ID);
    expect(row!.won).toBe(1);
    expect(row!.player_side).toBe("defenders");
    expect(row!.difficulty).toBe("karl");
    expect(row!.duration_seconds).toBe(300);
    expect(row!.move_count).toBe(42);
  });

  it("sets won=0 when winnerSide differs from playerSide", async () => {
    const cookie = await makeSessionCookie();
    await postGame({ ...validPayload, winnerSide: "attackers" }, cookie);

    const row = await env.DB.prepare(
      "SELECT won FROM game_results WHERE user_id = ?",
    )
      .bind(TEST_USER_ID)
      .first<{ won: number }>();

    expect(row!.won).toBe(0);
  });

  it("increments site_stats.total_registered_games", async () => {
    const cookie = await makeSessionCookie();
    await postGame(validPayload, cookie);

    const stats = await env.DB.prepare(
      "SELECT total_registered_games FROM site_stats WHERE id = 1",
    ).first<{ total_registered_games: number }>();

    expect(stats!.total_registered_games).toBe(1);
  });

  it("accepts durationSeconds = 0", async () => {
    const cookie = await makeSessionCookie();
    const res = await postGame({ ...validPayload, durationSeconds: 0 }, cookie);
    expect(res.status).toBe(201);
  });

  it("accepts moveCount = 0", async () => {
    const cookie = await makeSessionCookie();
    const res = await postGame({ ...validPayload, moveCount: 0 }, cookie);
    expect(res.status).toBe(201);
  });
});

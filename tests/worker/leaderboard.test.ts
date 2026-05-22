// ABOUT: Integration tests for GET /api/leaderboard — anonymous, edge-cached.
// ABOUT: Verifies public-only filter, ordering, row limit, and Cache-Control header.

import { SELF, env, applyD1Migrations } from "cloudflare:test";
import { describe, it, expect, beforeAll, beforeEach } from "vitest";
import { phase6Migrations } from "../helpers/migrations";

const BASE = "https://example.com";
const LEADERBOARD_URL = `${BASE}/api/leaderboard`;

async function seedProfile(
  userId: string,
  displayName: string,
  isPublic: 0 | 1 = 1,
) {
  await env.DB.prepare(
    "INSERT OR IGNORE INTO leaderboard_profiles (user_id, email, display_name, is_public) VALUES (?, ?, ?, ?)",
  )
    .bind(userId, `${userId}@test.example.com`, displayName, isPublic)
    .run();
}

async function seedGameResult(
  userId: string,
  won: 0 | 1,
  difficulty: "thrall" | "karl" | "jarl" = "karl",
  durationSeconds = 120,
) {
  await env.DB.prepare(
    `INSERT INTO game_results (id, user_id, won, player_side, difficulty, duration_seconds, move_count)
     VALUES (?, ?, ?, 'defenders', ?, ?, 30)`,
  )
    .bind(`game-${Math.random().toString(36).slice(2)}`, userId, won, difficulty, durationSeconds)
    .run();
}

describe("GET /api/leaderboard", () => {
  beforeAll(async () => {
    await applyD1Migrations(env.DB, phase6Migrations);
  });

  beforeEach(async () => {
    await (caches as unknown as { default: Cache }).default.delete(new Request(LEADERBOARD_URL));
    await env.DB.prepare("DELETE FROM game_results").run();
    await env.DB.prepare("DELETE FROM leaderboard_profiles").run();
  });

  it("returns 200 with empty rows array when no public profiles exist", async () => {
    const res = await SELF.fetch(LEADERBOARD_URL);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { rows: unknown[] };
    expect(body.rows).toEqual([]);
  });

  it("does not require a session cookie (anonymous access)", async () => {
    const res = await SELF.fetch(LEADERBOARD_URL);
    expect(res.status).toBe(200);
  });

  it("returns Cache-Control: public, max-age=60 header", async () => {
    const res = await SELF.fetch(LEADERBOARD_URL);
    expect(res.headers.get("Cache-Control")).toBe("public, max-age=60");
  });

  it("excludes private profiles (is_public = 0)", async () => {
    await seedProfile("pub-user", "viking_pub001", 1);
    await seedProfile("priv-user", "viking_priv01", 0);
    await seedGameResult("pub-user", 1);
    await seedGameResult("priv-user", 1);

    const res = await SELF.fetch(LEADERBOARD_URL);
    const body = (await res.json()) as { rows: Array<{ displayName: string }> };

    expect(body.rows).toHaveLength(1);
    expect(body.rows[0]!.displayName).toBe("viking_pub001");
  });

  it("orders rows by totalWins DESC, then displayName ASC on ties", async () => {
    await seedProfile("user-a", "viking_aaa", 1);
    await seedProfile("user-b", "viking_bbb", 1);
    await seedProfile("user-c", "viking_ccc", 1);

    // user-a: 3 wins, user-b: 3 wins, user-c: 1 win
    await seedGameResult("user-a", 1);
    await seedGameResult("user-a", 1);
    await seedGameResult("user-a", 1);
    await seedGameResult("user-b", 1);
    await seedGameResult("user-b", 1);
    await seedGameResult("user-b", 1);
    await seedGameResult("user-c", 1);

    const res = await SELF.fetch(LEADERBOARD_URL);
    const body = (await res.json()) as { rows: Array<{ displayName: string; totalWins: number }> };

    // user-a and user-b tied at 3 wins, alphabetical order → aaa before bbb
    expect(body.rows[0]!.displayName).toBe("viking_aaa");
    expect(body.rows[1]!.displayName).toBe("viking_bbb");
    expect(body.rows[2]!.displayName).toBe("viking_ccc");
  });

  it("returns correct aggregates for a row", async () => {
    await seedProfile("agg-user", "viking_agg01", 1);
    await seedGameResult("agg-user", 1, "jarl", 95);
    await seedGameResult("agg-user", 1, "karl", 120);
    await seedGameResult("agg-user", 0, "thrall", 200);

    const res = await SELF.fetch(LEADERBOARD_URL);
    const body = (await res.json()) as {
      rows: Array<{
        rank: number;
        userId: string;
        displayName: string;
        totalWins: number;
        totalLosses: number;
        bestDifficulty: string;
        bestTimeSec: number;
      }>;
    };

    expect(body.rows).toHaveLength(1);
    const row = body.rows[0]!;
    expect(row.rank).toBe(1);
    expect(row.displayName).toBe("viking_agg01");
    expect(row.totalWins).toBe(2);
    expect(row.totalLosses).toBe(1);
    expect(row.bestDifficulty).toBe("jarl");
    expect(row.bestTimeSec).toBe(95); // shortest win duration
  });

  it("returns at most 100 rows", async () => {
    // Seed 105 public profiles with 1 win each
    const insertStmts = [];
    for (let i = 0; i < 105; i++) {
      const userId = `bulk-user-${i.toString().padStart(3, "0")}`;
      const displayName = `viking_b${i.toString().padStart(5, "0")}`;
      insertStmts.push(
        env.DB.prepare(
          "INSERT OR IGNORE INTO leaderboard_profiles (user_id, email, display_name, is_public) VALUES (?, ?, ?, 1)",
        ).bind(userId, `${userId}@test.example.com`, displayName),
      );
    }
    await env.DB.batch(insertStmts);

    const res = await SELF.fetch(LEADERBOARD_URL);
    const body = (await res.json()) as { rows: unknown[] };
    expect(body.rows.length).toBeLessThanOrEqual(100);
  });
});

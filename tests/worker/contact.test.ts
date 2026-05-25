// ABOUT: Integration tests for POST /api/contact.
// ABOUT: Covers schema validation, Turnstile verification, rate limiting, and success path.
// ABOUT: Stubs global fetch (same isolate as Worker) to intercept the Turnstile API call.

import { SELF, env } from "cloudflare:test";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const BASE = "https://example.com";
const CONTACT_URL = `${BASE}/api/contact`;

function stubTurnstileResponse(success: boolean) {
  // Response must be created inside the mock fn (lazily), not pre-built outside a
  // request context — workerd enforces per-request I/O isolation on ReadableStream bodies.
  vi.stubGlobal(
    "fetch",
    vi.fn().mockImplementation(() =>
      Promise.resolve(
        new Response(JSON.stringify({ success }), {
          headers: { "Content-Type": "application/json" },
        }),
      ),
    ),
  );
}

async function postContact(body: unknown, ip = "1.2.3.4"): Promise<Response> {
  return SELF.fetch(CONTACT_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", "CF-Connecting-IP": ip },
    body: JSON.stringify(body),
  });
}

describe("POST /api/contact", () => {
  beforeEach(async () => {
    const list = await env.KV.list({ prefix: "contact_rl:" });
    for (const k of list.keys) await env.KV.delete(k.name);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns 400 for missing fields (no Turnstile token)", async () => {
    const res = await postContact({ email: "test@example.com", message: "Hello" });
    expect(res.status).toBe(400);
  });

  it("returns 400 for invalid email", async () => {
    const res = await postContact({ email: "not-an-email", message: "Hello", turnstileToken: "t" });
    expect(res.status).toBe(400);
  });

  it("returns 400 when Turnstile verification fails", async () => {
    stubTurnstileResponse(false);
    const res = await postContact({
      email: "test@example.com",
      message: "Hello from test",
      turnstileToken: "bad-token",
    });
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: string };
    expect(body.error).toBe("turnstile_failed");
  });

  it("returns 200 { ok: true } on success", async () => {
    stubTurnstileResponse(true);
    const res = await postContact({
      email: "sender@example.com",
      message: "Hello from test",
      turnstileToken: "valid-token",
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean };
    expect(body.ok).toBe(true);
  });

  it("returns 429 when rate limit is already at max", async () => {
    const ip = "9.9.9.9";
    await env.KV.put(`contact_rl:${ip}`, "3", { expirationTtl: 3600 });
    stubTurnstileResponse(true);
    const res = await postContact(
      { email: "test@example.com", message: "Hello", turnstileToken: "t" },
      ip,
    );
    expect(res.status).toBe(429);
    const body = (await res.json()) as { error: string };
    expect(body.error).toBe("rate_limit_exceeded");
  });
});

// ABOUT: Contact form route — POST /api/contact.
// ABOUT: Validates Turnstile token, rate-limits by IP (3/hr), sends email notification.

import { Hono } from "hono";
import { z } from "zod/v4";
import { createEmailer } from "../email/index.js";

const RATE_WINDOW_TTL = 3600;
const CONTACT_RATE_LIMIT = 3;

const contactSchema = z.object({
  email: z.email(),
  message: z.string().min(1).max(5000),
  turnstileToken: z.string().min(1),
});

export const contact = new Hono<{ Bindings: Env }>();

contact.post("/contact", async (c) => {
  let body: { email: string; message: string; turnstileToken: string };
  try {
    const raw = await c.req.json();
    body = contactSchema.parse(raw);
  } catch {
    return c.json({ error: "invalid_request" }, 400);
  }

  // Verify Turnstile token — fail closed: any error (outage, bad response) rejects the request.
  const ip = c.req.header("CF-Connecting-IP");
  try {
    const formData = new FormData();
    formData.append("secret", c.env.TURNSTILE_SECRET_KEY);
    formData.append("response", body.turnstileToken);
    if (ip) formData.append("remoteip", ip);

    const turnstileRes = await fetch(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      { method: "POST", body: formData },
    );
    if (!turnstileRes.ok) {
      return c.json({ error: "turnstile_failed" }, 400);
    }
    const turnstileJson = (await turnstileRes.json()) as { success: boolean; "error-codes"?: string[] };
    if (!turnstileJson.success) {
      return c.json({ error: "turnstile_failed" }, 400);
    }
  } catch {
    return c.json({ error: "turnstile_failed" }, 400);
  }

  // Rate-limit by IP (3/hr)
  const rlKey = `contact_rl:${ip ?? "unknown"}`;
  const rawCount = await c.env.KV.get(rlKey);
  const count = rawCount ? parseInt(rawCount, 10) : 0;
  if (count >= CONTACT_RATE_LIMIT) {
    return c.json({ error: "rate_limit_exceeded" }, 429);
  }
  await c.env.KV.put(rlKey, String(count + 1), { expirationTtl: RATE_WINDOW_TTL });

  const emailer = createEmailer(c.env);
  await emailer.sendContactNotification(body.email, body.message);

  return c.json({ ok: true });
});

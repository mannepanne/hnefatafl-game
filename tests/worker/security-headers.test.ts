// ABOUT: Verifies security headers are present on both API and asset responses.
// ABOUT: Regression guard for the securityheaders.com grade — see middleware/security-headers.ts.

import { SELF } from "cloudflare:test";
import { describe, it, expect } from "vitest";

const REQUIRED_HEADERS: Record<string, RegExp> = {
  "content-security-policy": /default-src 'self'/,
  "x-content-type-options": /^nosniff$/,
  "x-frame-options": /^DENY$/,
  "referrer-policy": /^strict-origin-when-cross-origin$/,
  "permissions-policy": /camera=\(\)/,
};

describe("security headers", () => {
  it("are present on an API response", async () => {
    const response = await SELF.fetch("https://example.com/api/health");
    for (const [name, pattern] of Object.entries(REQUIRED_HEADERS)) {
      expect(response.headers.get(name), name).toMatch(pattern);
    }
  });

  it("are present on a non-API (asset) response", async () => {
    const response = await SELF.fetch("https://example.com/some/path");
    for (const [name, pattern] of Object.entries(REQUIRED_HEADERS)) {
      expect(response.headers.get(name), name).toMatch(pattern);
    }
  });

  it("scopes the CSP to the external resources the app loads", async () => {
    const response = await SELF.fetch("https://example.com/api/health");
    const csp = response.headers.get("content-security-policy") ?? "";
    // Cloudflare Insights beacon, Google Fonts, and Turnstile must stay allowed.
    expect(csp).toContain("https://static.cloudflareinsights.com");
    expect(csp).toContain("https://fonts.googleapis.com");
    expect(csp).toContain("https://challenges.cloudflare.com");
    // script-src must not fall back to unsafe-inline (the built HTML has no inline scripts).
    expect(csp).not.toMatch(/script-src[^;]*'unsafe-inline'/);
  });
});

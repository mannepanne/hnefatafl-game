// ABOUT: Security response headers (CSP, Referrer-Policy, etc.) applied to every response.
// ABOUT: HSTS is intentionally omitted — it is set at the Cloudflare edge to keep one source of truth.
// Decision rationale: REFERENCE/decisions/2026-05-29-security-response-headers.md

// Content-Security-Policy scoped to the resources the app actually loads:
// - script: bundled app JS (self), Cloudflare Web Analytics beacon, Turnstile widget
// - style: bundled CSS (self), runtime inline style attributes from React/R3F, Google Fonts stylesheet
// - font: Google Fonts files
// - img: bundled assets + data:/blob: for runtime textures
// - connect: own API, Cloudflare Insights beacon endpoint, Turnstile verification
// - frame: Turnstile renders its challenge in an iframe
const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "script-src 'self' https://static.cloudflareinsights.com https://challenges.cloudflare.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com",
  "img-src 'self' data: blob:",
  "connect-src 'self' https://cloudflareinsights.com https://static.cloudflareinsights.com https://challenges.cloudflare.com",
  "frame-src https://challenges.cloudflare.com",
  "worker-src 'self' blob:",
].join("; ");

// Disable browser features the game never uses.
const PERMISSIONS_POLICY = [
  "accelerometer=()",
  "autoplay=()",
  "camera=()",
  "display-capture=()",
  "encrypted-media=()",
  "geolocation=()",
  "gyroscope=()",
  "interest-cohort=()",
  "magnetometer=()",
  "microphone=()",
  "midi=()",
  "payment=()",
  "usb=()",
].join(", ");

const SECURITY_HEADERS: Record<string, string> = {
  "Content-Security-Policy": CONTENT_SECURITY_POLICY,
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": PERMISSIONS_POLICY,
};

/**
 * Return a copy of `res` with security headers added.
 *
 * The response is reconstructed because responses from `env.ASSETS.fetch()`
 * have immutable headers that cannot be mutated in place.
 */
export function withSecurityHeaders(res: Response): Response {
  const next = new Response(res.body, res);
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
    next.headers.set(name, value);
  }
  return next;
}

// ABOUT: Augments the wrangler-generated Env with runtime secrets not in wrangler.toml [vars].
// ABOUT: These are set via `wrangler secret put` and never committed to the repository.

declare interface Env {
  SESSION_SECRET: string;
  TURNSTILE_SECRET_KEY: string;
}

# Hnefatafl

A faithful browser port of the Viking-age board game Hnefatafl ("king's table"). Single-player against an AI on a 3D board, three difficulty levels, Copenhagen ruleset on an 11×11 board.

Live at [hnefatafl.hultberg.org](https://hnefatafl.hultberg.org). Runs entirely on Cloudflare's free plan — Workers + D1 + KV.

## How to play

Hnefatafl is an asymmetric game. The **defender** controls a king and twelve warriors starting in the centre; the goal is to get the king to any corner. The **attacker** controls twenty-four warriors starting on the edges; the goal is to capture the king first.

Pick a side and a difficulty (Thrall, Karl, or Jarl) and play against the AI on a 3D board.

## Quick start

```bash
bun install            # also runs `wrangler types` to generate worker-configuration.d.ts
bun run dev            # Vite + Worker dev server
bun run test           # Vitest (both pools: workers + node)
bun run typecheck      # tsc --noEmit
bun run build          # client SPA + Worker SSR bundle
bun run deploy         # build + wrangler deploy (requires wrangler login; merging to main deploys automatically via GitHub Actions)
```

> Use `bun run test`, NOT `bun test` — the latter invokes Bun's built-in runner and skips the Vitest config.

## First-time Cloudflare setup

Production deploys need real D1 / KV IDs in `wrangler.toml` and a Custom Domain attached to the Worker. Full walkthrough: [REFERENCE/environment-setup.md](./REFERENCE/environment-setup.md).

## Stack

- **Runtime:** Cloudflare Workers (Hono) + Static Assets binding (single deploy unit for SPA + API)
- **Frontend:** React 18 + Vite + TypeScript (strict) + Tailwind + shadcn/ui
- **3D board:** `@react-three/fiber` + `drei` + `three`
- **Database:** Cloudflare D1 + Drizzle ORM
- **KV:** Cloudflare KV (magic-link tokens, rate-limits)
- **Email:** Cloudflare Email Sending (magic-link auth, contact form notifications)
- **Bot protection:** Cloudflare Turnstile (contact form)
- **Tests:** Vitest + `@cloudflare/vitest-pool-workers`
- **Package manager:** Bun

## Repository layout

```
src/
  worker/        Worker entry, Hono routes, email, types
  client/        React SPA (Vite entry, pages, components)
  db/            Drizzle schema + migrations
  shared/        Game engine and AI (pure TypeScript, no dependencies)
tests/
  worker/        Workers-pool tests (real bindings via Miniflare)
  client/        Browser-pool tests (React components)
  shared/        Node-pool tests (pure logic)
SPECIFICATIONS/  Active phase specs (and ORIGINAL_IDEA + ARCHIVE)
REFERENCE/       How-it-works docs + ADRs (decisions/)
.claude/         Collaboration config + review skills
```

## Origin

Port of an existing prototype ([SPECIFICATIONS/ORIGINAL_IDEA/ClaudeShipSource/](./SPECIFICATIONS/ORIGINAL_IDEA/ClaudeShipSource/)) onto a Cloudflare-only stack. Game behaviour, visuals, and AI feel match the prototype — the port is faithful, not a redesign.

## License

Personal project, no license declared. If you want to use any of this, ask.

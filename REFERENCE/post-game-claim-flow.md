# Post-game claim flow

**When to read:** Debugging "why didn't my anonymous game save after sign-in?", modifying the magic-link auth round-trip, or extending the pending game feature.

---

## What it is

When an anonymous player finishes a game and submits their email, the game result cannot be saved immediately — `POST /api/games` requires an authenticated session. Magic-link auth causes a **cold page reload** (the browser navigates away and back), wiping all in-memory state. localStorage bridges the gap.

## The four-step flow

```
1. Game ends → GameOverDialog shows CTA email form
         ↓
2. Player submits email → savePendingGameResult() writes to localStorage
                        → requestMagicLink() sends the link
         ↓
3. Player clicks link → /auth/verify loads (cold reload, new page)
                      → VerifyPage calls onSuccess(user) on App
         ↓
4. App.onSuccess reads localStorage → shows 'claiming' view
                                    → calls POST /api/games
                                    → navigates to /profile
```

## Files involved

| File | Role |
|---|---|
| `src/client/lib/pendingGame.ts` | localStorage utility: save / get / clear, 24h TTL |
| `src/client/components/game/GameOverDialog.tsx` | CTA email form; calls `savePendingGameResult` before `requestMagicLink` |
| `src/client/App.tsx` | `VerifyPage.onSuccess` — reads pending game, calls `recordGameResult`, navigates |
| `src/client/state/appView.ts` | `'claiming'` view — transient loading state, no URL path |

## Key design decisions

**Save before send.** `savePendingGameResult` is called before `await requestMagicLink(...)`. If the network call fails or the user closes the tab, the game is already staged and can be claimed on the next successful sign-in (within the TTL).

**Do not clear on error.** If `requestMagicLink` returns an error, the pending game is left in localStorage. The user can try again later with the same email and the game will still be claimable.

**24h TTL.** `getPendingGameResult` returns `null` for entries older than 24 hours. This prevents a stale game from being mistakenly claimed if the user signs up days later from a different device.

**Error swallowing.** If `recordGameResult` fails (network error, server error), the error is logged to console but the user is still navigated to their profile. A failed claim is not catastrophic — the user has their account; they just won't see that one game in their history.

## Edge cases

- **Private browsing / quota exceeded:** `savePendingGameResult` fails silently. The CTA form still submits the magic link; the user just won't have the game claimed.
- **Wrong-shape localStorage entry:** `getPendingGameResult` returns `null` if `savedAt` is missing or not a number, preventing corrupt data from flowing to `recordGameResult`.
- **No pending game after sign-in:** If `getPendingGameResult` returns `null`, `onSuccess` skips the claim entirely and navigates to the menu instead of profile.
- **Multiple tabs / devices:** Only one pending game is stored at a time (keyed by `hnefatafl_pending_game`). A later game overwrites an earlier one.

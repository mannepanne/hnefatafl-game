# Phase 9: Post-game sign-up capture

## Phase overview

**Phase number:** 9  
**Phase name:** Post-game sign-up capture  
**Estimated timeframe:** 1–2 days  
**Dependencies:** Phases 1–8 complete (auth, game results, profile page all live)

After an anonymous user finishes a game, the victory/defeat dialog gains a compact "save this battle" section with an inline email field. When they request a magic link from there, the game data is staged in localStorage. After they click the link and authenticate, the staged game is automatically submitted and they land on their profile page — where it now appears in their history.

---

## Scope and deliverables

**Trigger:** CTA appears after **every** anonymous game until the user signs up. (Confirmed product decision — not first-game-only.)

### Prerequisite — ship the bug fix first

`incrementAnonymousGamesCount()` currently fires for authenticated users too (confirmed in `GameOverDialog.tsx` lines 69–73). This is a standalone defect unrelated to this feature. Ship it as its own small PR before or alongside this one — do not bundle it into the Phase 9 PR.

### In scope

- [ ] Inline "save this battle" CTA section in `GameOverDialog` — visible only to unauthenticated users
- [ ] Inline email form (same flow as `SignInPage`) within the dialog, no separate page navigation
- [ ] Fix existing bug: `incrementAnonymousGamesCount()` should only fire for unauthenticated users (currently fires for all users, including authenticated)
- [ ] localStorage utility for staging/retrieving/clearing a pending game result (with 24-hour TTL)
- [ ] Brief "claiming your battle…" loading state in `App.tsx` between auth success and profile navigation, so the game is awaited before redirecting
- [ ] Auto-submit hook in `App.tsx`: on auth success, if a staged game exists, submit it (awaited) then navigate to profile
- [ ] Tests for the localStorage utility and the modified components
- [ ] Documentation: update `REFERENCE/` if implementation notes are warranted

### Out of scope

- Saving multiple anonymous games (only the game that prompted the sign-up is saved)
- Cross-browser/cross-device claim (magic link must be opened in the same browser)
- Changing the magic-link email content
- Blocking the game result flow (sign-up is always optional)
- Decrementing `total_anonymous_games` on claim — a game played anonymously legitimately contributed to that counter; the same game will also increment `total_registered_games` after claiming, which is an accepted minor double-count on the vanity totals

### Acceptance criteria

- [ ] `GameOverDialog` shows the CTA section when `isAuthenticated` is false; hides it when true
- [ ] Submitting an email from the dialog stages the game in localStorage and shows a "check your email" confirmation
- [ ] Clicking a magic link in the same browser results in the staged game being submitted to `POST /api/games`
- [ ] After successful claim the user lands on the profile page and the game appears in their history
- [ ] If the magic link is opened in a different browser (no staged game), auth completes normally and navigates to the menu — no error shown
- [ ] Staged games older than 24 hours are silently discarded (not submitted); user navigates to menu as normal
- [ ] If the user submits the CTA on a second game before claiming the first, the second game overwrites the first in localStorage — the most recently saved game is always the one that gets claimed
- [ ] If the magic link request returns a rate-limit error, `clearPendingGameResult()` is NOT called — the game remains staged for a future auth attempt
- [ ] If `recordGameResult` fails after auth, the error is logged, `clearPendingGameResult()` has already been called, and the user navigates to profile silently (no error screen)
- [ ] If localStorage is unavailable (private browsing / quota exceeded), `savePendingGameResult` fails silently — the CTA still sends the magic link; the game is simply not saved
- [ ] All tests passing with 95%+ coverage (see coverage note below); `bun run typecheck` passes

---

## Technical approach

### Architecture decisions

**Pending game stored in localStorage, re-submitted client-side after auth**

- **Choice:** Stage the game result in localStorage at CTA submit time; re-submit via the existing `POST /api/games` endpoint after the magic link completes.
- **Rationale:** Anonymous games are not currently persisted in D1 — the `game_results` table requires a `user_id` FK, and anonymous submissions return `401`. Adding a nullable anonymous-session column to `game_results` plus a backend merge step would work, but it introduces a schema migration, server-side session-tracking complexity, and KV usage — for a feature that already has all the necessary data in memory on the client. localStorage is the simplest reliable option.
- **Alternatives considered:**
  - *KV staging + server-side merge*: game data stored in KV at CTA submit, merged at `/auth/verify`. Requires passing a session ID through the magic link URL (query param), a new KV key namespace, and server-side merge logic. Higher complexity for no UX gain.
  - *Schema change — nullable `user_id`*: store anonymous games in `game_results` with a temporary UUID; reassign at auth. Requires migration, changes the NOT NULL constraint on a FK, and adds cleanup jobs for unclaimed rows.
- **Limitation accepted:** If the magic link is opened in a different browser, the pending game is lost. The auth still completes — only the first game isn't saved. This is disclosed nowhere (it would be premature); the happy path is same-browser, which is the dominant case.

**CTA inline in the dialog, not a navigation to `SignInPage`**

- **Choice:** Embed the email form directly inside `GameOverDialog` rather than navigating to `SignInPage`.
- **Rationale:** The emotional moment is at the dialog. Navigating away before the user has entered their email breaks the flow and reduces conversion. `requestMagicLink` doesn't require Turnstile (only the contact form does), so a self-contained form is straightforward.

### Key files and components

**New file:**
```
src/client/lib/pendingGame.ts          — stage/retrieve/clear pending game result
src/client/lib/pendingGame.test.ts     — unit tests
```

**Files to modify:**
```
src/client/components/game/GameOverDialog.tsx
  — add isAuthenticated prop; only call incrementAnonymousGamesCount() when !isAuthenticated;
    render CTA section; call requestMagicLink + savePendingGameResult on submit

tests/client/components/gameOverDialog.test.ts  (already exists — currently tests describeReason only)
  — add component rendering tests for CTA visibility, form states, localStorage write,
    and the incrementAnonymousGamesCount guard

src/client/pages/GamePage.tsx
  — pass isAuthenticated={!!currentUser} to GameOverDialog

src/client/App.tsx
  — add 'claiming' to the AppView union
  — add render branch: if (view === 'claiming') return <ClaimingScreen />
  — in VerifyPage.onSuccess: check getPendingGameResult(); if found and not expired,
    setView('claiming'), await recordGameResult, clearPendingGameResult, navigate to 'profile'

vitest.config.ts (or vitest.config.ts coverage section)
  — remove src/client/components/game/** from the coverage exclusion list so GameOverDialog
    component rendering is counted toward the 95%+ target
```

**Coverage note:** `vitest.config.ts` currently excludes `src/client/components/game/**` from coverage. This exclusion must be removed for the 95%+ claim to hold for the new GameOverDialog component tests. The existing `describeReason` tests already pass without the exclusion; removing it just makes coverage honest.

### Data shape

```typescript
// src/client/lib/pendingGame.ts

interface PendingGameResult {
  won: boolean;
  playerSide: 'attackers' | 'defenders';
  difficulty: 'thrall' | 'karl' | 'jarl';
  durationSeconds: number;
  moveCount: number;
  savedAt: number; // Date.now() — used for TTL check
}

const KEY = 'hnefatafl_pending_game';
const TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

export function savePendingGameResult(game: Omit<PendingGameResult, 'savedAt'>): void
export function getPendingGameResult(): PendingGameResult | null  // returns null if missing or expired
export function clearPendingGameResult(): void
```

### GameOverDialog changes

Add `isAuthenticated: boolean` to `GameOverDialogProps`.

When `!isAuthenticated`, render a compact section between the stats grid and the action buttons:

```
── thin separator ──────────────────────────────

Keep your results             ← small Cinzel heading, gold colour
Register to save your results and track your progress.   ← Cormorant Garamond body

[your@email.com              ] [Save →]   ← inline form, same styles as SignInPage

── or if submitted: ────────────────────────────
Link sent to your@email.com — check your inbox.
```

The form has three states: `idle` → `loading` → `sent`. Error states match `SignInPage` (rate limit, generic).

On submit:
1. `savePendingGameResult({ won: playerWon, playerSide, difficulty, durationSeconds: duration, moveCount })`
2. `await requestMagicLink(email.trim().toLowerCase())`
3. Show `sent` state (or error)

### App.tsx change — VerifyPage.onSuccess

Add a `'claiming'` view to the view union so the transition from auth success to profile has a brief loading state rather than racing navigation with the API call.

```typescript
onSuccess={async (user) => {
  window.history.replaceState(null, '', '/');
  setCurrentUser(user);
  const pending = getPendingGameResult();
  clearPendingGameResult(); // always clear, even if expired or claim fails
  if (pending) {
    setView('claiming'); // renders a "Claiming your battle…" screen
    try {
      await recordGameResult({
        playerSide: pending.playerSide,
        winnerSide: pending.won
          ? pending.playerSide
          : pending.playerSide === 'attackers' ? 'defenders' : 'attackers',
        difficulty: pending.difficulty,
        durationSeconds: pending.durationSeconds,
        moveCount: pending.moveCount,
      });
    } catch (err: unknown) {
      console.error('Failed to claim pending game:', err);
    }
    navigate('profile');
  } else {
    navigate('menu');
  }
}}
```

`getPendingGameResult()` returns `null` for expired entries, so no additional TTL check is needed here.

**`ClaimingScreen` component** (inline in App.tsx or a tiny separate file): full-screen parchment background, centred single line of text — "Saving your battle to the chronicle…" — in the same Cinzel style as `VerifyPage`. No spinner, no cancel button. It flashes briefly on fast connections and slightly longer on slow ones; that's fine.

---

## Testing strategy

### Unit tests — `pendingGame.test.ts`

- `savePendingGameResult` writes to localStorage with a `savedAt` timestamp
- `getPendingGameResult` returns the stored value when fresh
- `getPendingGameResult` returns null when the stored entry is older than 24 hours
- `getPendingGameResult` returns null when nothing is stored
- `clearPendingGameResult` removes the key
- Handles malformed JSON in localStorage without throwing (return null)

### Component tests — `GameOverDialog`

- CTA section is rendered when `isAuthenticated={false}`
- CTA section is not rendered when `isAuthenticated={true}`
- `incrementAnonymousGamesCount` is called when `isAuthenticated={false}`
- `incrementAnonymousGamesCount` is NOT called when `isAuthenticated={true}`
- Submitting the email form calls `requestMagicLink` and `savePendingGameResult`
- Shows loading state while submitting
- Shows "check your email" confirmation after successful submission
- Shows error message for rate limit and generic failures
- Submitting the form does NOT call `onPlayAgain` or `onBackToMenu`

### Manual testing checklist

- [ ] Finish a game as anonymous user → CTA section appears in the dialog
- [ ] Enter email → "check your email" confirmation shows; localStorage key `hnefatafl_pending_game` is set
- [ ] Play Again or Back to Menu still works normally (CTA is not blocking)
- [ ] Click magic link in same browser → "Saving your battle to the chronicle…" screen shows briefly → lands on profile page with the game in history
- [ ] Click magic link in a different browser → lands on menu, no error, no game saved
- [ ] Finish a game as authenticated user → CTA section is absent
- [ ] `localStorage.setItem('hnefatafl_pending_game', '{"savedAt": 0}')` then authenticate → stale entry is discarded, navigate to menu
- [ ] Submit CTA on game #1, play again, submit CTA on game #2, click magic link → game #2 appears in history (not game #1)
- [ ] Finish a game as authenticated user → `incrementAnonymousGamesCount` is NOT called (verify in network tab — no `POST /api/stats/anonymous-games` request)

---

## Pre-commit checklist

Before creating PR:

- [ ] `bun run test` — all tests passing
- [ ] `bun run typecheck` — no errors
- [ ] `bun run test:coverage` — 95%+ coverage maintained
- [ ] Manual checklist above completed
- [ ] No `console.log` left (only `console.error` for the fire-and-forget game claim)
- [ ] No secrets or sensitive data

---

## PR workflow

**Branch:** `feature/post-game-signup-capture`  
**PR title:** `Add post-game sign-up capture for anonymous users`  
**Review:** `/review-pr` (standard tier expected — touches auth flow and localStorage, but no schema changes or new API routes)

---

## Edge cases and considerations

### Known risks

- **`recordGameResult` fails after auth**: The `await` means we wait for the result before navigating. On failure the error is logged and we still navigate to profile — the game won't appear in history. Acceptable: a claim failure is rare (network error during auth) and surfacing an error screen at that moment is more disruptive than silent failure. Future: could add a toast notification.
- **`winnerSide` reconstruction**: The pending payload stores `won: boolean` + `playerSide`. The `winnerSide` needed by `recordGameResult` is derived as `won ? playerSide : otherSide`. This is correct but relies on `playerSide` being the only human player — which is always true in this single-player game.
- **StrictMode double-invocation**: The `savePendingGameResult` call in the form `handleSubmit` is safe — it's user-initiated, not a `useEffect`, so it won't double-fire.
- **Rate-limited magic link submit**: If `requestMagicLink` returns a rate limit error, `clearPendingGameResult()` must NOT be called — the game stays staged so the user can try again later (request a new link, click it, and claim). The form shows the rate-limit error message as normal.
- **localStorage unavailable** (private/incognito browsing, storage quota): `savePendingGameResult` wraps the `localStorage.setItem` call in a try/catch and fails silently. The CTA email form continues to work — the user gets the magic link — but the game won't be claimed on auth.

### Security considerations

- Game result data in localStorage is user-controllable. `recordGameResult` validates all fields server-side (`duration >= 0`, `moveCount >= 0`, valid enums) — no additional client-side hardening needed.
- No PII beyond the email address is stored in localStorage; the email is only held ephemerally in the form's React state (not persisted).

### Future optimisation opportunities

- Add a "dismiss and don't show again" flag in localStorage for users who repeatedly ignore the CTA
- Show the CTA only on a win (higher emotional valence) — easy to gate with `playerWon`
- Customise the magic-link email subject/body when a pending game exists (e.g., "Claim your victory — sign in to save your battle")

---

## Related documentation

- [Root CLAUDE.md](../CLAUDE.md) — project navigation
- [05-magic-link-auth.md](./ARCHIVE/05-magic-link-auth.md) — auth implementation reference
- [06-leaderboard-and-profile.md](./ARCHIVE/06-leaderboard-and-profile.md) — profile page (landing target after claim)
- [testing-strategy.md](../REFERENCE/testing-strategy.md) — testing approach

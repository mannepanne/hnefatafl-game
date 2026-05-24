# Phase 7: Textured pieces

## Phase overview

**Phase number:** 7
**Phase name:** Textured piece style
**Dependencies:** Phase 6 complete

**Brief description:**
Adds a second piece style — hand-illustrated pieces rendered as cross-plane billboards with a GLSL alpha-mask shader. Textures are bundled as static assets and served from the existing Cloudflare CDN via the `[assets]` binding. A style toggle on the menu page lets any user (anonymous or signed-in) switch between ornate (existing lathe style) and textured; the choice persists to `localStorage`.

> **Delivery decision:** Textures are a frozen 8-file deploy artifact in Phase 7 — there is no upload UI until Phase 8. Using the existing `[assets]` binding delivers the same CDN performance as a dedicated R2 bucket, without the additional infrastructure. R2 + manifest + admin upload land together in Phase 8 where they have a real consumer.

---

## Scope and deliverables

### In scope

- [ ] `scripts/optimise-textures.ts` — resizes and compresses source PNGs to power-of-two dimensions; run once, output committed to `public/textures/`
- [ ] Optimised PNGs at `public/textures/{type}/{view}.png` (8 files: `king` and `warrior`, each with `front`, `back`, `left`, `right`) committed to the repository
- [ ] `TexturedPiece.tsx` — cross-plane billboard component ported from prototype, including GLSL alpha-mask shader, hover/selection glow, shadow disc, animate-on-move
- [ ] `TexturedPieceBody` exported separately from `TexturedPiece.tsx` for reuse in the capture animation (matches the `OrnatePieceBody` export pattern)
- [ ] `getTextureUrl(pieceType, view)` — pure function in `TexturedPiece.tsx` that builds the `/textures/{type}/{view}.png` path; no version token (bundled assets are cache-busted by Cloudflare's CDN headers)
- [ ] `Board3D.tsx` updated: reads `usePieceStyle()` directly; wraps live pieces in `<Suspense fallback={<OrnatePiece/>}>`; renders `TexturedPiece` or `OrnatePiece` based on style; updates `CapturedPieceEffect` to use `TexturedPieceBody` conditionally
- [ ] Style toggle on `MenuPage.tsx` — below the difficulty selector, accessible to all users
- [ ] Tests for `TexturedPiece` (smoke) and `Board3D` style-switching logic

### Out of scope

- R2 bucket, manifest endpoint, custom domain, upload script (Phase 8)
- `useTextureAvailability` hook — not needed; bundled assets are atomically present with the deploy
- Per-piece-type readiness branching — not needed for the same reason
- Multiple texture sets or variants
- WebGL fallback for browsers without shader support
- Admin texture upload UI (Phase 8)

### Acceptance criteria

- [ ] Selecting "Textured" on the menu page switches all board pieces to the illustrated style when a game starts (no page reload)
- [ ] Selecting "Ornate" restores lathe pieces
- [ ] Style choice persists across page reloads (`localStorage` key `hnefatafl-piece-style`)
- [ ] Anonymous users can toggle the style (no sign-in required)
- [ ] Defender pieces render without tint; attacker pieces render with warm brown tint matching the prototype
- [ ] King renders at 1.2× scale vs warrior
- [ ] While a texture is loading, the piece shows as an `OrnatePiece` (Suspense fallback) then switches — no blank/broken piece
- [ ] Capture animation uses `TexturedPieceBody` when textured style is active
- [ ] If a texture fails to decode (corrupt file), the affected piece falls back to ornate rendering
- [ ] Optimised PNGs are power-of-two dimensions
- [ ] All tests passing at coverage targets
- [ ] Type checking passes
- [ ] Magnus plays at least one full game at each difficulty with textured style active

---

## Technical approach

### ⚠️ Critical: prototype → project semantic mapping

The prototype and this project use *different* meanings for the same-sounding style values. A literal port of prototype branch conditions wires the toggle backwards.

| Prototype | Meaning in prototype | This project |
|---|---|---|
| `'classic'` | Cylinder/lathe pieces | `'ornate'` |
| `'ornate'` | Textured pieces (lathe as loading fallback) | `'textured'` |

**The prototype couples the fallback into the style choice:** `pieceStyle === 'ornate'` in the prototype means "textured-when-ready, lathe-as-Suspense-fallback." This project already *decoupled* these — `'ornate'` always means lathe, `'textured'` always means textured, and the Suspense fallback (`<OrnatePiece>`) is independent of the style value.

**Rule:** Every prototype Board3D branch that reads `pieceStyle === 'ornate'` must be rewritten to `pieceStyle === 'textured'`. The Suspense fallback is always `<OrnatePiece>` — never make it conditional on the style value.

### Asset delivery

Textures live in `public/textures/` and are served by the `[assets]` binding (Cloudflare CDN, same edge network as a custom R2 domain). No Worker CPU is consumed per request.

```
public/textures/
  king/
    front.png   back.png   left.png   right.png
  warrior/
    front.png   back.png   left.png   right.png
```

URL at runtime: `/textures/{type}/{view}.png` — a plain string, no dynamic discovery needed.

### Texture optimisation script

Source PNGs are in `SPECIFICATIONS/ORIGINAL_IDEA/Gamepieces/`: `King-brutal/king-{view}.png` and `Soldier-one/warrior-{view}.png`. They are 1152×921 px (~600–880 KB each uncompressed, ~5.3 MB total), non-power-of-two. Non-POT textures trigger Three.js mipmapping warnings and increase GPU memory.

`scripts/optimise-textures.ts` (run once via `bun run scripts/optimise-textures.ts`):
- Uses `sharp` (devDependency)
- Reads all 8 source PNGs
- Resizes to 1024×1024 with `fit: 'contain'` and transparent padding (preserves aspect ratio, produces square POT canvas)
- Compresses with PNG optimisation (`compressionLevel: 9`, `adaptiveFiltering: true`)
- Writes to `public/textures/{type}/{view}.png`, creating directories as needed
- Source→output path mapping:
  - `King-brutal/king-{view}.png` → `king/{view}.png`
  - `Soldier-one/warrior-{view}.png` → `warrior/{view}.png`

After running, commit the 8 output files. The script stays in `scripts/` for documentation but does not need to be re-run unless source images change.

### Key files and components

**New files:**
```
public/textures/king/{front,back,left,right}.png     — committed optimised textures
public/textures/warrior/{front,back,left,right}.png
scripts/optimise-textures.ts                          — one-off processing script
src/client/components/game/TexturedPiece.tsx          — port from prototype
src/client/components/game/TexturedPiece.test.tsx     — smoke tests
```

**Files to modify:**
```
package.json (or package.json devDependencies)  — add sharp
src/client/components/game/Board3D.tsx          — style-conditional rendering, Suspense, CapturedPieceEffect
src/client/pages/MenuPage.tsx                   — piece-style toggle section
```

**Files confirmed unchanged:**
```
src/client/hooks/usePieceStyle.ts   — hook is correct; no changes needed
src/client/components/game/OrnatePiece.tsx
wrangler.toml                       — no new bindings
src/worker/                         — no new routes
```

**No `GamePage.tsx` changes needed.** `Board3D` calls `usePieceStyle()` directly (the hook reads `localStorage`); no prop threading through `GamePage` is required.

### `TexturedPiece.tsx` — porting notes

Port verbatim from `SPECIFICATIONS/ORIGINAL_IDEA/ClaudeShipSource/src/components/game/TexturedPiece.tsx` with these adaptations:

1. **Remove `version?` prop** from both `TexturedPieceBody` and `TexturedPiece` — not needed; cache-busting is handled by CDN headers on bundled assets. Remove from `getTextureUrl` signature.
2. **Replace `getTextureUrl`** — remove the Supabase SDK call; replace with:
   ```typescript
   export function getTextureUrl(pieceType: PieceType, view: PieceView): string {
     return `/textures/${pieceType}/${view}`.png`;
   }
   ```
3. **`TexturedPieceBody` interface** becomes `{ pieceType, isDefender, isKing }` (no `version?`).
4. **Add `onError` handling** in `TexturedPlane`: if a texture fails to load (`TextureLoader` error callback), emit an error event up to `Board3D` so it can fall back to `OrnatePiece` for that piece. Alternatively, `TexturedPiece` can accept an `onTextureError?: () => void` prop.
5. **All other logic** (GLSL shader, cross-planes, hover/selection glow, shadow disc, animate-on-move, `REST_Y`, `SELECTED_Y`) — port verbatim.

### `Board3D.tsx` — changes

Board3D calls `usePieceStyle()` directly (does not receive it as a prop — `Board3DProps` is unchanged):

```typescript
import { usePieceStyle } from '@/client/hooks/usePieceStyle';
import TexturedPiece from '@/client/components/game/TexturedPiece';
import { Suspense } from 'react';

// Inside Scene (the inner R3F component):
const { style } = usePieceStyle();
```

**Live piece rendering** — replace the current `<OrnatePiece>` map with:
```tsx
{gameState.pieces.map(piece => {
  const isSelected = uiState.selectedPiece?.id === piece.id;
  const isPlayerPiece = /* same logic as today */;
  const pieceType = piece.type === 'king' ? 'king' : 'warrior';

  return style === 'textured' ? (
    <Suspense key={piece.id} fallback={
      <OrnatePiece piece={piece} isSelected={isSelected}
        isPlayerPiece={isPlayerPiece} onClick={() => onPieceClick(piece)} />
    }>
      <TexturedPiece piece={piece} isSelected={isSelected}
        isPlayerPiece={isPlayerPiece} onClick={() => onPieceClick(piece)}
        pieceType={pieceType} />
    </Suspense>
  ) : (
    <OrnatePiece key={piece.id} piece={piece} isSelected={isSelected}
      isPlayerPiece={isPlayerPiece} onClick={() => onPieceClick(piece)} />
  );
})}
```

**`CapturedPieceEffect`** — add `usePieceStyle()` call and conditional body:
```tsx
import { TexturedPieceBody } from '@/client/components/game/TexturedPiece';

function CapturedPieceEffect({ piece, startTime, onDone }) {
  const { style } = usePieceStyle();
  const isKing = piece.type === 'king';
  const pieceType = isKing ? 'king' : 'warrior';
  // ... existing animation logic unchanged ...
  return (
    <group position={[x, 0.35, z]}>
      {/* flash mesh unchanged */}
      <group ref={groupRef}>
        {style === 'textured' ? (
          <Suspense fallback={<OrnatePieceBody isKing={isKing} isDefender={isDefender} transparent />}>
            <TexturedPieceBody pieceType={pieceType} isDefender={isDefender} isKing={isKing} />
          </Suspense>
        ) : (
          <OrnatePieceBody isKing={isKing} isDefender={isDefender} transparent />
        )}
      </group>
    </group>
  );
}
```

Note: the `transparent` prop on `OrnatePieceBody` is for the capture fade effect — `TexturedPieceBody` handles opacity via its GLSL `uOpacity` uniform, which `CapturedPieceEffect`'s `traverse` already sets.

### Style toggle — `MenuPage.tsx`

Add a compact appearance section below the difficulty selector and above the "Begin Battle" button. For all users (anonymous and signed-in). Calls `usePieceStyle()`.

Example structure (match existing design language — parchment palette, Cinzel font):
```tsx
const { style, setStyle } = usePieceStyle();

<div className="mb-6">
  <h3 className="text-[#8b7a68] text-[10px] tracking-[0.3em] uppercase mb-3 text-center">
    Piece style
  </h3>
  <div className="grid grid-cols-2 gap-3">
    {(['ornate', 'textured'] as const).map(s => (
      <button key={s} onClick={() => setStyle(s)}
        className={`p-3 rounded-lg border transition-all duration-300 text-center ${
          style === s ? 'border-[#b8860b]/50 bg-white shadow-lg' : 'border-[#c4b8a8] bg-white/60'
        }`}>
        <div className="text-[#3a2a1a] text-sm tracking-wider font-semibold capitalize">{s}</div>
      </button>
    ))}
  </div>
</div>
```

---

## Testing strategy

### Coverage targets

The project-wide vitest config excludes `src/client/components/game/**` from coverage by policy. `TexturedPiece.tsx` therefore does not count toward the 95% target — **do not promise 95% on it**. Coverage targets apply to any new utility functions outside the `game/` components directory.

### Tests

**`src/client/components/game/TexturedPiece.test.tsx`** — smoke tests only (not coverage-counted):
- Renders `TexturedPieceBody` without crashing for king/defender, warrior/attacker, warrior/defender, king/attacker
- `getTextureUrl` returns correct paths: `getTextureUrl('king', 'front')` → `/textures/king/front.png`

**`Board3D.tsx` style-switching** — integration-level:
- Verify `usePieceStyle()` is called inside Board3D (mock it; confirm the component responds to style changes)
- Confirm `OrnatePiece` renders when style is `'ornate'`
- Confirm `TexturedPiece` renders inside Suspense when style is `'textured'`

### Manual testing checklist

- [ ] Toggle to "Textured" on menu → game shows illustrated pieces
- [ ] Toggle to "Ornate" → lathe pieces restored
- [ ] Reload page → style preference persists
- [ ] Defender pieces have no tint; attacker pieces have warm brown tint
- [ ] King is visibly larger than warriors
- [ ] Hover glow and selection ring display on textured pieces
- [ ] Selected piece spins slowly
- [ ] Piece slides smoothly across board on move
- [ ] Capture animation plays with textured piece body when style is active
- [ ] First game start with textured style shows OrnatePiece briefly then switches (Suspense fallback working), not blank pieces
- [ ] Play a full game at each difficulty (Thrall, Karl, Jarl) with textured style active

---

## Pre-commit checklist

- [ ] Optimisation script runs cleanly: `bun run scripts/optimise-textures.ts`
- [ ] 8 output PNGs are POT (1024×1024), committed to `public/textures/`
- [ ] All tests passing: `bun run test`
- [ ] Type checking passes: `bun run typecheck`
- [ ] Coverage meets targets: `bun run test:coverage`
- [ ] Manual checklist complete
- [ ] Documentation updated:
  - [ ] Root `CLAUDE.md` phase status updated (Phase 7 complete → Phase 8 next)
  - [ ] `SPECIFICATIONS/CLAUDE.md` phase list updated
  - [ ] `06-leaderboard-and-profile.md` moved to `SPECIFICATIONS/ARCHIVE/` if not already done
  - [ ] `REFERENCE/environment-setup.md` updated: note that textures are bundled assets, no R2 setup needed for Phase 7
- [ ] No `console.log` or debug code
- [ ] No secrets in code

---

## PR workflow

### Branch naming
```
feature/phase-7-textured-pieces
```

### PR title
```
Phase 7: Textured piece style
```

### Deployment steps

1. Run `bun run scripts/optimise-textures.ts` locally (one-time)
2. Commit the 8 output PNGs
3. Merge PR → `wrangler deploy`
4. Verify `/textures/king/front.png` is reachable on production
5. Smoke test: toggle to textured, start a game, verify pieces render

### Review requirements

Use `/review-pr` — the dispatcher will triage. Chunk A is gone so this is a frontend-only PR plus a one-off script; likely routes to standard tier.

---

## Edge cases and considerations

### Known risks

- **Texture-decode failure:** if a PNG is corrupt or the file is missing, Three.js's `TextureLoader` fires an error callback (not a Suspense rejection). `TexturedPiece` should accept an `onTextureError?: () => void` prop or handle it internally, logging to console and rendering nothing (the Suspense fallback will have already shown `OrnatePiece` during load; on error the piece can remain as ornate).

- **First-render flash:** `useLoader` suspends on first use per URL. The Suspense fallback (`<OrnatePiece>`) shows briefly then switches to textured. This is acceptable and self-healing. If Magnus wants instant textured rendering, `useLoader.preload(THREE.TextureLoader, url)` can be called in a `useEffect` in `Board3D` when style is `'textured'`, before pieces mount — but this is optional; the Suspense fallback already handles it gracefully.

- **Non-POT source images:** the optimisation script handles this by resizing to 1024×1024. If the source images are ever replaced, re-run the script.

### Performance considerations

- Textures are served from the same Cloudflare CDN edge as all other static assets — no additional latency
- `useLoader` caches textures by URL; each of the 8 files is only fetched once per session
- 1024×1024 PNG at ~100–200 KB each after optimisation; ~1 MB total download

### Security considerations

- Static PNGs in `public/` — no authentication, no sensitive data, no access controls needed

### Accessibility considerations

- The style toggle is a set of buttons; it must be keyboard-accessible (already the case with native `<button>` elements)
- No ARIA additions required beyond what the native elements provide

---

## Technical debt introduced

None anticipated.

---

## Related documentation

- [Root CLAUDE.md](../CLAUDE.md) — project navigation
- [Phase 6 spec](./ARCHIVE/06-leaderboard-and-profile.md) — previous phase
- [Phase 8 stub](./08-admin-and-contact.md) — next phase (R2 + admin upload land here)
- [testing-strategy.md](../REFERENCE/testing-strategy.md) — testing approach
- [environment-setup.md](../REFERENCE/environment-setup.md) — environment configuration

## Prototype references

- [`TexturedPiece.tsx`](./ORIGINAL_IDEA/ClaudeShipSource/src/components/game/TexturedPiece.tsx) — port target (adapt per porting notes above)
- [`Board3D.tsx`](./ORIGINAL_IDEA/ClaudeShipSource/src/components/game/Board3D.tsx) — reference for Suspense patterns (but note semantic inversion — see mapping table)
- [`SPECIFICATIONS/ORIGINAL_IDEA/Gamepieces/`](./ORIGINAL_IDEA/Gamepieces/) — source PNGs

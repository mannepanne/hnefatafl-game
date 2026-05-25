// ABOUT: localStorage utility for staging a game result across the magic-link auth round-trip.
// ABOUT: Stores one pending game at a time; expires after 24 hours to prevent stale claims.

import type { Side, Difficulty } from '@/shared/game/types';

interface PendingGameResult {
  won: boolean;
  playerSide: Side;
  difficulty: Difficulty;
  durationSeconds: number;
  moveCount: number;
  savedAt: number;
}

const KEY = 'hnefatafl_pending_game';
const TTL_MS = 24 * 60 * 60 * 1000;

export function savePendingGameResult(game: Omit<PendingGameResult, 'savedAt'>): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...game, savedAt: Date.now() }));
  } catch {
    // Private browsing / storage quota exceeded — fail silently.
  }
}

export function getPendingGameResult(): PendingGameResult | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PendingGameResult;
    if (typeof parsed.savedAt !== 'number') return null;
    if (Date.now() - parsed.savedAt > TTL_MS) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearPendingGameResult(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // ignore
  }
}

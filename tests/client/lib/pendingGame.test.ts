// ABOUT: Unit tests for the pendingGame localStorage utility.
// ABOUT: Covers save/get/clear, TTL expiry, malformed JSON, and private-browsing failure.

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  savePendingGameResult,
  getPendingGameResult,
  clearPendingGameResult,
} from '../../../src/client/lib/pendingGame';

const GAME: Parameters<typeof savePendingGameResult>[0] = {
  won: true,
  playerSide: 'defenders',
  difficulty: 'karl',
  durationSeconds: 120,
  moveCount: 18,
};

describe('pendingGame', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    localStorage.clear();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  describe('savePendingGameResult', () => {
    it('writes to localStorage with a savedAt timestamp', () => {
      const before = Date.now();
      savePendingGameResult(GAME);
      const raw = localStorage.getItem('hnefatafl_pending_game');
      expect(raw).not.toBeNull();
      const parsed = JSON.parse(raw!);
      expect(parsed.savedAt).toBeGreaterThanOrEqual(before);
      expect(parsed.savedAt).toBeLessThanOrEqual(Date.now());
    });

    it('stores all game fields correctly', () => {
      savePendingGameResult(GAME);
      const raw = JSON.parse(localStorage.getItem('hnefatafl_pending_game')!);
      expect(raw.won).toBe(true);
      expect(raw.playerSide).toBe('defenders');
      expect(raw.difficulty).toBe('karl');
      expect(raw.durationSeconds).toBe(120);
      expect(raw.moveCount).toBe(18);
    });

    it('overwrites an existing pending game', () => {
      savePendingGameResult(GAME);
      savePendingGameResult({ ...GAME, difficulty: 'jarl', moveCount: 42 });
      const result = getPendingGameResult();
      expect(result?.difficulty).toBe('jarl');
      expect(result?.moveCount).toBe(42);
    });

    it('fails silently when localStorage throws', () => {
      vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new DOMException('QuotaExceededError');
      });
      expect(() => savePendingGameResult(GAME)).not.toThrow();
    });
  });

  describe('getPendingGameResult', () => {
    it('returns the stored game when it is fresh', () => {
      savePendingGameResult(GAME);
      const result = getPendingGameResult();
      expect(result).not.toBeNull();
      expect(result?.won).toBe(true);
      expect(result?.playerSide).toBe('defenders');
    });

    it('returns null when nothing is stored', () => {
      expect(getPendingGameResult()).toBeNull();
    });

    it('returns null when the stored entry is older than 24 hours', () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
      savePendingGameResult(GAME);

      // Advance 24 hours + 1 second
      vi.setSystemTime(new Date('2026-01-02T00:00:01Z'));
      expect(getPendingGameResult()).toBeNull();
    });

    it('returns the game when stored exactly at the TTL boundary (< 24 hours)', () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
      savePendingGameResult(GAME);

      // Advance just under 24 hours
      vi.setSystemTime(new Date('2026-01-01T23:59:59Z'));
      expect(getPendingGameResult()).not.toBeNull();
    });

    it('returns null for malformed JSON without throwing', () => {
      localStorage.setItem('hnefatafl_pending_game', 'not-valid-json{{{');
      expect(getPendingGameResult()).toBeNull();
    });

    it('returns null when JSON is valid but savedAt is missing or wrong type', () => {
      localStorage.setItem('hnefatafl_pending_game', JSON.stringify({ won: true }));
      expect(getPendingGameResult()).toBeNull();
    });

    it('returns null when localStorage.getItem throws', () => {
      vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
        throw new Error('storage unavailable');
      });
      expect(getPendingGameResult()).toBeNull();
    });
  });

  describe('clearPendingGameResult', () => {
    it('removes the key from localStorage', () => {
      savePendingGameResult(GAME);
      clearPendingGameResult();
      expect(localStorage.getItem('hnefatafl_pending_game')).toBeNull();
    });

    it('does not throw when nothing is stored', () => {
      expect(() => clearPendingGameResult()).not.toThrow();
    });

    it('fails silently when localStorage.removeItem throws', () => {
      vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
        throw new Error('storage unavailable');
      });
      expect(() => clearPendingGameResult()).not.toThrow();
    });
  });
});

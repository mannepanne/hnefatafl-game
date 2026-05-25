// ABOUT: Tests for GameOverDialog — pure helper describeReason and component rendering.
// ABOUT: Covers counter gating, CTA visibility, form submission, error states, and action buttons.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import GameOverDialog, { describeReason } from '../../../src/client/components/game/GameOverDialog';

vi.mock('@/client/lib/api', () => ({
  incrementAnonymousGamesCount: vi.fn().mockResolvedValue(undefined),
  requestMagicLink: vi.fn(),
}));

vi.mock('@/client/lib/pendingGame', () => ({
  savePendingGameResult: vi.fn(),
}));

import { incrementAnonymousGamesCount, requestMagicLink } from '@/client/lib/api';
import { savePendingGameResult } from '@/client/lib/pendingGame';

const baseProps = {
  winner: 'defenders' as const,
  winReason: { kind: 'king-escaped' as const },
  playerSide: 'defenders' as const,
  difficulty: 'karl' as const,
  duration: 125,
  moveCount: 20,
  isAuthenticated: false,
  onPlayAgain: vi.fn(),
  onBackToMenu: vi.fn(),
};

describe('describeReason', () => {
  it('king-captured: headline names the King, detail mentions four sides', () => {
    const result = describeReason({ kind: 'king-captured' });
    expect(result.headline).toContain('King');
    expect(result.detail).toMatch(/four sides/i);
  });

  it('king-escaped: headline names the King, detail mentions corner', () => {
    const result = describeReason({ kind: 'king-escaped' });
    expect(result.headline).toContain('King');
    expect(result.detail).toMatch(/corner/i);
  });

  it('no-legal-moves (attackers stuck): headline mentions attackers', () => {
    const result = describeReason({ kind: 'no-legal-moves', stuckSide: 'attackers' });
    expect(result.headline.toLowerCase()).toContain('attacker');
    expect(result.detail.toLowerCase()).toContain('attacker');
  });

  it('no-legal-moves (defenders stuck): headline mentions defenders', () => {
    const result = describeReason({ kind: 'no-legal-moves', stuckSide: 'defenders' });
    expect(result.headline.toLowerCase()).toContain('defender');
    expect(result.detail.toLowerCase()).toContain('defender');
  });

  it('attackers-insufficient: headline indicates siege is broken', () => {
    const result = describeReason({ kind: 'attackers-insufficient' });
    expect(result.headline.toLowerCase()).toContain('siege');
    expect(result.detail).toMatch(/three/i);
  });

  it('all variants return non-empty headline and detail', () => {
    const variants = [
      describeReason({ kind: 'king-captured' }),
      describeReason({ kind: 'king-escaped' }),
      describeReason({ kind: 'no-legal-moves', stuckSide: 'attackers' }),
      describeReason({ kind: 'no-legal-moves', stuckSide: 'defenders' }),
      describeReason({ kind: 'attackers-insufficient' }),
    ];
    for (const v of variants) {
      expect(v.headline.length).toBeGreaterThan(0);
      expect(v.detail.length).toBeGreaterThan(0);
    }
  });
});

describe('GameOverDialog component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(requestMagicLink).mockResolvedValue({ ok: true });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('anonymous games counter', () => {
    it('increments the counter when the player is not authenticated', () => {
      render(<GameOverDialog {...baseProps} isAuthenticated={false} />);
      expect(incrementAnonymousGamesCount).toHaveBeenCalledOnce();
    });

    it('does not increment the counter when the player is authenticated', () => {
      render(<GameOverDialog {...baseProps} isAuthenticated={true} />);
      expect(incrementAnonymousGamesCount).not.toHaveBeenCalled();
    });
  });

  describe('CTA visibility', () => {
    it('shows the sign-up CTA for anonymous users', () => {
      render(<GameOverDialog {...baseProps} isAuthenticated={false} />);
      expect(screen.getByText(/keep your results/i)).toBeInTheDocument();
      expect(screen.getByRole('textbox')).toBeInTheDocument();
    });

    it('hides the sign-up CTA for authenticated users', () => {
      render(<GameOverDialog {...baseProps} isAuthenticated={true} />);
      expect(screen.queryByText(/keep your results/i)).not.toBeInTheDocument();
      expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    });
  });

  describe('form submission', () => {
    it('stages the game before sending the magic link', async () => {
      render(<GameOverDialog {...baseProps} />);
      fireEvent.change(screen.getByRole('textbox'), { target: { value: 'test@example.com' } });
      fireEvent.click(screen.getByRole('button', { name: /save/i }));

      expect(savePendingGameResult).toHaveBeenCalledWith({
        won: true,
        playerSide: 'defenders',
        difficulty: 'karl',
        durationSeconds: 125,
        moveCount: 20,
      });

      await waitFor(() => {
        expect(requestMagicLink).toHaveBeenCalledWith('test@example.com');
      });
    });

    it('shows confirmation after a successful link send', async () => {
      render(<GameOverDialog {...baseProps} />);
      fireEvent.change(screen.getByRole('textbox'), { target: { value: 'user@test.com' } });
      fireEvent.click(screen.getByRole('button', { name: /save/i }));

      await waitFor(() => {
        expect(screen.getByText(/link sent/i)).toBeInTheDocument();
      });
    });

    it('shows a rate-limit error message', async () => {
      vi.mocked(requestMagicLink).mockResolvedValue({ error: 'rate_limit_exceeded' });
      render(<GameOverDialog {...baseProps} />);
      fireEvent.change(screen.getByRole('textbox'), { target: { value: 'user@test.com' } });
      fireEvent.click(screen.getByRole('button', { name: /save/i }));

      await waitFor(() => {
        expect(screen.getByText(/too many requests/i)).toBeInTheDocument();
      });
    });

    it('shows a generic error message for other failures', async () => {
      vi.mocked(requestMagicLink).mockResolvedValue({ error: 'server_error' });
      render(<GameOverDialog {...baseProps} />);
      fireEvent.change(screen.getByRole('textbox'), { target: { value: 'user@test.com' } });
      fireEvent.click(screen.getByRole('button', { name: /save/i }));

      await waitFor(() => {
        expect(screen.getByText(/something went wrong/i)).toBeInTheDocument();
      });
    });

    it('keeps the pending game staged on error', async () => {
      vi.mocked(requestMagicLink).mockResolvedValue({ error: 'rate_limit_exceeded' });
      render(<GameOverDialog {...baseProps} />);
      fireEvent.change(screen.getByRole('textbox'), { target: { value: 'user@test.com' } });
      fireEvent.click(screen.getByRole('button', { name: /save/i }));

      await waitFor(() => {
        expect(screen.getByText(/too many requests/i)).toBeInTheDocument();
      });
      // staged once on submit, never cleared on error
      expect(savePendingGameResult).toHaveBeenCalledOnce();
    });
  });

  describe('win/loss display', () => {
    it('shows Victory when winner matches playerSide', () => {
      render(<GameOverDialog {...baseProps} winner="defenders" playerSide="defenders" />);
      expect(screen.getByText(/victory/i)).toBeInTheDocument();
    });

    it('shows Defeat when winner differs from playerSide', () => {
      render(<GameOverDialog {...baseProps} winner="attackers" playerSide="defenders" />);
      expect(screen.getByText(/defeat/i)).toBeInTheDocument();
    });

    it('derives won=false correctly when submitting a loss', async () => {
      render(<GameOverDialog {...baseProps} winner="attackers" playerSide="defenders" />);
      fireEvent.change(screen.getByRole('textbox'), { target: { value: 'loser@test.com' } });
      fireEvent.click(screen.getByRole('button', { name: /save/i }));

      expect(savePendingGameResult).toHaveBeenCalledWith(
        expect.objectContaining({ won: false }),
      );
    });
  });

  describe('action buttons', () => {
    it('calls onPlayAgain when Play Again is clicked', () => {
      const onPlayAgain = vi.fn();
      render(<GameOverDialog {...baseProps} onPlayAgain={onPlayAgain} />);
      fireEvent.click(screen.getByRole('button', { name: /play again/i }));
      expect(onPlayAgain).toHaveBeenCalledOnce();
    });

    it('calls onBackToMenu when Back to Menu is clicked', () => {
      const onBackToMenu = vi.fn();
      render(<GameOverDialog {...baseProps} onBackToMenu={onBackToMenu} />);
      fireEvent.click(screen.getByRole('button', { name: /back to menu/i }));
      expect(onBackToMenu).toHaveBeenCalledOnce();
    });
  });
});

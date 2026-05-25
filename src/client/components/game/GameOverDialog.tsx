// ABOUT: Modal dialog displayed when a game ends — shows result, stats, and actions.
// ABOUT: Anonymous users see a sign-up CTA to save their result; counter only fires for anon games.

import { useEffect, useRef, useState } from 'react';
import type { Side, Difficulty, WinReason } from '@/shared/game/types';
import { Button } from '@/client/components/ui/button';
import { incrementAnonymousGamesCount, requestMagicLink } from '@/client/lib/api';
import { savePendingGameResult } from '@/client/lib/pendingGame';

interface GameOverDialogProps {
  winner: Side;
  winReason: WinReason;
  playerSide: Side;
  difficulty: Difficulty;
  duration: number;
  moveCount: number;
  isAuthenticated: boolean;
  onPlayAgain: () => void;
  onBackToMenu: () => void;
}

const difficultyNames: Record<Difficulty, string> = {
  thrall: 'Thrall',
  karl: 'Karl',
  jarl: 'Jarl',
};

export function describeReason(reason: WinReason): { headline: string; detail: string } {
  switch (reason.kind) {
    case 'king-captured':
      return {
        headline: 'The King is slain',
        detail: 'The attackers hemmed in the King on all four sides, capturing him where he stood.',
      };
    case 'king-escaped':
      return {
        headline: 'The King escapes',
        detail: 'The King reached one of the four corner strongholds and broke free from the siege.',
      };
    case 'no-legal-moves':
      return reason.stuckSide === 'attackers'
        ? {
            headline: 'The attackers are paralysed',
            detail: 'The attackers have no legal moves left — unable to act, they concede the field.',
          }
        : {
            headline: 'The defenders are paralysed',
            detail: 'The defenders have no legal moves left — unable to act, they concede the field.',
          };
    case 'attackers-insufficient':
      return {
        headline: 'The siege is broken',
        detail: 'Fewer than three attackers remain — not enough to ever surround the King. Victory is beyond their reach.',
      };
  }
}

type CtaState = 'idle' | 'loading' | 'sent';

export default function GameOverDialog({
  winner,
  winReason,
  playerSide,
  difficulty,
  duration,
  moveCount,
  isAuthenticated,
  onPlayAgain,
  onBackToMenu,
}: GameOverDialogProps) {
  const playerWon = winner === playerSide;
  const recorded = useRef(false);
  const [ctaEmail, setCtaEmail] = useState('');
  const [ctaState, setCtaState] = useState<CtaState>('idle');
  const [ctaError, setCtaError] = useState<string | null>(null);

  useEffect(() => {
    if (recorded.current) return;
    recorded.current = true;
    if (isAuthenticated) return;
    incrementAnonymousGamesCount();
  }, [isAuthenticated]);

  const handleCtaSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCtaError(null);
    setCtaState('loading');
    savePendingGameResult({ won: playerWon, playerSide, difficulty, durationSeconds: duration, moveCount });
    const result = await requestMagicLink(ctaEmail.trim().toLowerCase());
    if ('error' in result) {
      // Don't clear the pending game on error — it stays staged for a future attempt,
      // unless it's a rate limit (user can't get a link now, but may try later).
      setCtaError(result.error);
      setCtaState('idle');
      return;
    }
    setCtaState('sent');
  };

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  const { headline, detail } = describeReason(winReason);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
      <div
        className="bg-[#f5f0e8] border border-[#c4b8a8] rounded-xl p-8 max-w-md w-full mx-4 shadow-2xl"
        style={{ fontFamily: 'Cinzel, serif' }}
      >
        {/* Result */}
        <div className="text-center mb-6">
          <h2
            className={`text-3xl tracking-wider font-bold mb-2 ${
              playerWon ? 'text-[#b8860b]' : 'text-[#8b4040]'
            }`}
          >
            {playerWon ? 'Victory!' : 'Defeat'}
          </h2>
          <div className="h-px w-32 mx-auto bg-gradient-to-r from-transparent via-[#c4b8a8] to-transparent mb-4" />
          <p
            className="text-[#3a2a1a] text-base tracking-wide mb-2"
            style={{ fontFamily: 'Cinzel, serif' }}
          >
            {headline}
          </p>
          <p
            className="text-[#6b5d4f] text-sm leading-relaxed px-2"
            style={{ fontFamily: 'Georgia, serif' }}
          >
            {detail}
          </p>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-3 gap-4 mb-6">
          <div className="text-center">
            <div className="text-[#8b4513] text-xl tabular-nums">{moveCount}</div>
            <div className="text-[#8b7a68] text-[10px] tracking-[0.15em] uppercase">Moves</div>
          </div>
          <div className="text-center">
            <div className="text-[#8b4513] text-xl tabular-nums">{formatTime(duration)}</div>
            <div className="text-[#8b7a68] text-[10px] tracking-[0.15em] uppercase">Time</div>
          </div>
          <div className="text-center">
            <div className="text-[#8b4513] text-xl">{difficultyNames[difficulty]}</div>
            <div className="text-[#8b7a68] text-[10px] tracking-[0.15em] uppercase">Level</div>
          </div>
        </div>

        {/* Sign-up CTA — anonymous users only */}
        {!isAuthenticated && (
          <div className="mb-5">
            <div className="h-px w-full bg-gradient-to-r from-transparent via-[#c4b8a8] to-transparent mb-4" />
            {ctaState === 'sent' ? (
              <p className="text-center text-[#6b5d4f] text-xs leading-relaxed" style={{ fontFamily: 'Cormorant Garamond, serif', fontSize: '14px' }}>
                Link sent to <strong>{ctaEmail}</strong> — check your inbox.
              </p>
            ) : (
              <>
                <p className="text-center text-[#8b6914] text-xs tracking-[0.12em] uppercase mb-1">
                  Keep your results
                </p>
                <p className="text-center text-[#6b5d4f] text-xs mb-3" style={{ fontFamily: 'Cormorant Garamond, serif', fontSize: '13px' }}>
                  Register to save your results and track your progress.
                </p>
                <form onSubmit={handleCtaSubmit} className="flex gap-2">
                  <input
                    type="email"
                    value={ctaEmail}
                    onChange={(e) => setCtaEmail(e.target.value)}
                    placeholder="your@email.com"
                    required
                    disabled={ctaState === 'loading'}
                    className="flex-1 min-w-0 px-3 py-2 bg-white border border-[#c8b89a] rounded text-[#3a2a1a] text-xs placeholder-[#b8a888] focus:outline-none focus:border-[#8b6914] disabled:opacity-60"
                    style={{ fontFamily: 'Cormorant Garamond, serif', fontSize: '14px' }}
                  />
                  <button
                    type="submit"
                    disabled={ctaState === 'loading' || !ctaEmail.trim()}
                    className="px-3 py-2 bg-[#8b6914] hover:bg-[#7a5c10] disabled:opacity-50 disabled:cursor-not-allowed text-[#f5f0e8] text-[10px] tracking-[0.15em] uppercase rounded whitespace-nowrap transition-colors"
                  >
                    {ctaState === 'loading' ? '…' : 'Save →'}
                  </button>
                </form>
                {ctaError && (
                  <p className="mt-2 text-xs text-red-700" style={{ fontFamily: 'Cormorant Garamond, serif' }}>
                    {ctaError === 'rate_limit_exceeded'
                      ? 'Too many requests — please wait before trying again.'
                      : 'Something went wrong. Please try again.'}
                  </p>
                )}
              </>
            )}
          </div>
        )}

        {/* Actions */}
        <div className="flex flex-col gap-3">
          <Button
            onClick={onPlayAgain}
            className="w-full bg-[#8b4513] hover:bg-[#a0522d] text-[#f5f0e8] font-bold tracking-wider"
          >
            Play Again
          </Button>
          <Button
            onClick={onBackToMenu}
            variant="outline"
            className="w-full border-[#c4b8a8] text-[#5c4a38] hover:bg-[#ebe4d6] hover:text-[#3a2a1a]"
          >
            Back to Menu
          </Button>
        </div>
      </div>
    </div>
  );
}

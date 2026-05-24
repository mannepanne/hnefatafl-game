// ABOUT: Component tests for ProfilePage — seven sections, zero-game state, identity editor.

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ProfileData, GameEntry } from '../../../src/client/lib/api';

vi.mock('../../../src/client/hooks/useLeaderboard', () => ({
  useLeaderboard: vi.fn(),
  useMyProfile: vi.fn(),
  useMyRecentGames: vi.fn(),
  usePatchProfile: vi.fn(),
}));

vi.mock('../../../src/client/lib/api', async (importOriginal) => {
  const mod = await importOriginal<typeof import('../../../src/client/lib/api')>();
  return { ...mod, signOut: vi.fn().mockResolvedValue(undefined) };
});

import { useMyProfile, useMyRecentGames, usePatchProfile } from '../../../src/client/hooks/useLeaderboard';
import ProfilePage from '../../../src/client/pages/ProfilePage';

const mockUseMyProfile = vi.mocked(useMyProfile);
const mockUseMyRecentGames = vi.mocked(useMyRecentGames);
const mockUsePatchProfile = vi.mocked(usePatchProfile);

const emptyBucket = () => ({ wins: 0, losses: 0, attackerWins: 0, attackerLosses: 0, defenderWins: 0, defenderLosses: 0 });

const profileWithGames: ProfileData = {
  userId: 'u1',
  displayName: 'viking_abc123',
  email: 'test@example.com',
  isPublic: true,
  isAdmin: false,
  rank: 3,
  bestTimeSec: 183,
  bestDifficulty: 'jarl',
  stats: {
    total:  { wins: 10, losses: 5, attackerWins: 5, attackerLosses: 2, defenderWins: 5, defenderLosses: 3 },
    thrall: { wins: 5, losses: 1, attackerWins: 3, attackerLosses: 0, defenderWins: 2, defenderLosses: 1 },
    karl:   { wins: 3, losses: 3, attackerWins: 1, attackerLosses: 1, defenderWins: 2, defenderLosses: 2 },
    jarl:   { wins: 2, losses: 1, attackerWins: 1, attackerLosses: 1, defenderWins: 1, defenderLosses: 0 },
  },
};

const profileZeroGames: ProfileData = {
  ...profileWithGames,
  rank: null,
  bestTimeSec: null,
  bestDifficulty: null,
  stats: { total: emptyBucket(), thrall: emptyBucket(), karl: emptyBucket(), jarl: emptyBucket() },
};

const adminProfile: ProfileData = { ...profileWithGames, isAdmin: true };

const recentGames: GameEntry[] = [
  {
    id: 'game-1',
    won: true,
    playerSide: 'defenders',
    difficulty: 'karl',
    durationSeconds: 300,
    moveCount: 40,
    playedAt: new Date(Date.now() - 3600_000).toISOString(),
  },
];

function renderPage(overrides?: { onSignedOut?: () => void; onDisplayNameChanged?: (n: string) => void }) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <ProfilePage
        onBack={vi.fn()}
        onShowAdmin={vi.fn()}
        onSignedOut={overrides?.onSignedOut ?? vi.fn()}
        onDisplayNameChanged={overrides?.onDisplayNameChanged ?? vi.fn()}
      />
    </QueryClientProvider>,
  );
}

function setupDefaultMocks(profile: ProfileData, games: GameEntry[] = recentGames) {
  mockUseMyProfile.mockReturnValue({ data: profile, isLoading: false } as ReturnType<typeof useMyProfile>);
  mockUseMyRecentGames.mockReturnValue({ data: games, isLoading: false } as ReturnType<typeof useMyRecentGames>);
  mockUsePatchProfile.mockReturnValue({ mutate: vi.fn(), isPending: false } as unknown as ReturnType<typeof usePatchProfile>);
}

describe('ProfilePage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders all seven sections for a user with game history', () => {
    setupDefaultMocks(profileWithGames);
    renderPage();

    // 1. Signed in as
    expect(screen.getByText('test@example.com')).toBeInTheDocument();
    // 2. Mastery
    expect(screen.getByText('Mastery')).toBeInTheDocument();
    // 3. Win Rate donut (text appears in heading and inside donut)
    expect(screen.getAllByText('Win Rate').length).toBeGreaterThanOrEqual(1);
    // 4. Recent Games
    expect(screen.getByText('Recent Games')).toBeInTheDocument();
    // 5. Identity editor
    expect(screen.getByText('Display Name')).toBeInTheDocument();
    // 6. Privacy notice
    expect(screen.getByText('Privacy')).toBeInTheDocument();
    // 7. Sign Out
    expect(screen.getByText('Sign Out')).toBeInTheDocument();
  });

  it('does not render Mastery or Win Rate sections when stats are all-zero', () => {
    setupDefaultMocks(profileZeroGames, []);
    renderPage();

    expect(screen.queryByText('Mastery')).not.toBeInTheDocument();
    expect(screen.queryByText('Win Rate')).not.toBeInTheDocument();
  });

  it('shows empty-state copy in Recent Games when game list is empty', () => {
    setupDefaultMocks(profileWithGames, []);
    renderPage();

    expect(screen.getByText(/no games yet/i)).toBeInTheDocument();
  });

  it('Save button is disabled when no changes have been made', () => {
    setupDefaultMocks(profileWithGames);
    renderPage();

    const saveBtn = screen.getByRole('button', { name: /save changes/i });
    expect(saveBtn).toBeDisabled();
  });

  it('Save button becomes enabled after editing display name', () => {
    setupDefaultMocks(profileWithGames);
    renderPage();

    const input = screen.getByRole('textbox');
    fireEvent.change(input, { target: { value: 'viking_newname' } });

    const saveBtn = screen.getByRole('button', { name: /save changes/i });
    expect(saveBtn).not.toBeDisabled();
  });

  it('Save button shows "Saving…" while PATCH is in flight', () => {
    setupDefaultMocks(profileWithGames);
    mockUsePatchProfile.mockReturnValue({ mutate: vi.fn(), isPending: true } as unknown as ReturnType<typeof usePatchProfile>);
    renderPage();

    expect(screen.getByRole('button', { name: /saving/i })).toBeInTheDocument();
  });

  it('does not render Admin Panel button when isAdmin is false', () => {
    setupDefaultMocks(profileWithGames);
    renderPage();

    expect(screen.queryByRole('button', { name: /admin panel/i })).not.toBeInTheDocument();
  });

  it('renders Admin Panel button when isAdmin is true', () => {
    setupDefaultMocks(adminProfile);
    renderPage();

    expect(screen.getByRole('button', { name: /admin panel/i })).toBeInTheDocument();
  });

  describe('handleSave payload', () => {
    it('omits displayName when only isPublic has changed', () => {
      const mutate = vi.fn();
      mockUsePatchProfile.mockReturnValue({ mutate, isPending: false } as unknown as ReturnType<typeof usePatchProfile>);
      setupDefaultMocks({ ...profileWithGames, isPublic: false });
      mockUsePatchProfile.mockReturnValue({ mutate, isPending: false } as unknown as ReturnType<typeof usePatchProfile>);
      renderPage();

      fireEvent.click(screen.getByRole('switch'));
      fireEvent.click(screen.getByRole('button', { name: /save changes/i }));

      expect(mutate).toHaveBeenCalledOnce();
      const [payload] = mutate.mock.calls[0] ?? [];
      expect(payload).not.toHaveProperty('displayName');
      expect(payload).toHaveProperty('isPublic', true);
    });

    it('includes displayName when the user has edited it', () => {
      const mutate = vi.fn();
      mockUsePatchProfile.mockReturnValue({ mutate, isPending: false } as unknown as ReturnType<typeof usePatchProfile>);
      renderPage();

      fireEvent.change(screen.getByRole('textbox'), { target: { value: 'custom_name' } });
      fireEvent.click(screen.getByRole('button', { name: /save changes/i }));

      expect(mutate).toHaveBeenCalledOnce();
      const [payload] = mutate.mock.calls[0] ?? [];
      expect(payload).toHaveProperty('displayName', 'custom_name');
    });
  });
});

// ABOUT: Component tests for LeaderboardPage — loading, empty, and populated states.

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { CurrentUser } from '../../../src/client/lib/api';
import type { LeaderboardRow } from '../../../src/client/lib/api';

vi.mock('../../../src/client/hooks/useLeaderboard', () => ({
  useLeaderboard: vi.fn(),
  useMyProfile: vi.fn(),
  useMyRecentGames: vi.fn(),
  usePatchProfile: vi.fn(),
}));

import { useLeaderboard } from '../../../src/client/hooks/useLeaderboard';
import LeaderboardPage from '../../../src/client/pages/LeaderboardPage';

const mockUseLeaderboard = vi.mocked(useLeaderboard);

function renderPage(currentUser: CurrentUser | null = null) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <LeaderboardPage
        onBack={vi.fn()}
        onShowProfile={vi.fn()}
        currentUser={currentUser}
      />
    </QueryClientProvider>,
  );
}

const sampleRows: LeaderboardRow[] = [
  {
    rank: 1,
    userId: 'user-1',
    displayName: 'viking_aaa111',
    totalWins: 10,
    totalLosses: 3,
    bestDifficulty: 'jarl',
    bestTimeSec: 183,
  },
  {
    rank: 2,
    userId: 'user-2',
    displayName: 'viking_bbb222',
    totalWins: 5,
    totalLosses: 7,
    bestDifficulty: 'karl',
    bestTimeSec: 240,
  },
];

describe('LeaderboardPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders loading state', () => {
    mockUseLeaderboard.mockReturnValue({ data: undefined, isLoading: true } as ReturnType<typeof useLeaderboard>);
    renderPage();
    expect(screen.getByText(/loading/i)).toBeInTheDocument();
  });

  it('renders empty state when rows array is empty', () => {
    mockUseLeaderboard.mockReturnValue({ data: [], isLoading: false } as unknown as ReturnType<typeof useLeaderboard>);
    renderPage();
    expect(screen.getByText(/no one has joined the leaderboard/i)).toBeInTheDocument();
  });

  it('renders rank, display name, W/L for each row', () => {
    mockUseLeaderboard.mockReturnValue({ data: sampleRows, isLoading: false } as ReturnType<typeof useLeaderboard>);
    renderPage();
    expect(screen.getByText('viking_aaa111')).toBeInTheDocument();
    expect(screen.getByText('viking_bbb222')).toBeInTheDocument();
    expect(screen.getByText(/10W \/ 3L/)).toBeInTheDocument();
    expect(screen.getByText(/5W \/ 7L/)).toBeInTheDocument();
  });

  it('renders best difficulty and best time for each row', () => {
    mockUseLeaderboard.mockReturnValue({ data: sampleRows, isLoading: false } as ReturnType<typeof useLeaderboard>);
    renderPage();
    expect(screen.getByText(/jarl/i)).toBeInTheDocument();
    expect(screen.getByText('3:03')).toBeInTheDocument(); // 183s = 3:03
  });

  it('renders "Manage visibility" hint when user is signed in', () => {
    mockUseLeaderboard.mockReturnValue({ data: sampleRows, isLoading: false } as ReturnType<typeof useLeaderboard>);
    renderPage({ userId: 'u1', displayName: 'viking_abc123', email: 'user@example.com' });
    expect(screen.getByText(/manage.*leaderboard visibility/i)).toBeInTheDocument();
  });

  it('does not render "Manage visibility" hint when user is not signed in', () => {
    mockUseLeaderboard.mockReturnValue({ data: sampleRows, isLoading: false } as ReturnType<typeof useLeaderboard>);
    renderPage(null);
    expect(screen.queryByText(/manage.*leaderboard visibility/i)).not.toBeInTheDocument();
  });
});

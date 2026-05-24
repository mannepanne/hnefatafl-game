// ABOUT: Tests for App routing — initial view selection, URL synchronisation, and popstate handling.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';

// MenuPage props are captured so tests can trigger navigation callbacks.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let capturedMenuProps: any = {};

vi.mock('@/client/pages/MenuPage', () => ({
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  default: (props: any) => {
    capturedMenuProps = props;
    return <div data-testid="menu-page" />;
  },
}));
vi.mock('@/client/pages/GamePage', () => ({ default: () => <div data-testid="game-page" /> }));
vi.mock('@/client/pages/RulesPage', () => ({ default: () => <div data-testid="rules-page" /> }));
vi.mock('@/client/pages/PrivacyPage', () => ({ default: () => <div data-testid="privacy-page" /> }));
vi.mock('@/client/pages/SignInPage', () => ({ default: () => <div data-testid="signin-page" /> }));
vi.mock('@/client/pages/VerifyPage', () => ({ default: () => <div data-testid="verify-page" /> }));
vi.mock('@/client/pages/LeaderboardPage', () => ({ default: () => <div data-testid="leaderboard-page" /> }));
vi.mock('@/client/pages/ProfilePage', () => ({ default: () => <div data-testid="profile-page" /> }));
vi.mock('@/client/pages/PlaceholderPage', () => ({ default: () => <div data-testid="placeholder-page" /> }));

vi.mock('@/client/lib/api', () => ({
  fetchCurrentUser: vi.fn().mockResolvedValue(null),
}));

import { fetchCurrentUser } from '@/client/lib/api';
import { App } from '@/client/App';

describe('App', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    capturedMenuProps = {};
    // Reset to / between tests that use jsdom's native history.
    window.history.pushState(null, '', '/');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('fetchCurrentUser gate', () => {
    it('skips fetchCurrentUser when initial path is /auth/verify', () => {
      vi.stubGlobal('location', { pathname: '/auth/verify', search: '', href: 'http://localhost/auth/verify' });
      render(<App />);
      expect(vi.mocked(fetchCurrentUser)).not.toHaveBeenCalled();
    });

    it('calls fetchCurrentUser on initial mount at the menu', () => {
      vi.stubGlobal('location', { pathname: '/', search: '', href: 'http://localhost/' });
      render(<App />);
      expect(vi.mocked(fetchCurrentUser)).toHaveBeenCalledOnce();
    });
  });

  describe('initial view from URL path', () => {
    it.each([
      ['/how-to-play', 'rules-page'],
      ['/privacy', 'privacy-page'],
      ['/leaderboard', 'leaderboard-page'],
      ['/sign-in', 'signin-page'],
      ['/profile', 'profile-page'],
      ['/auth/verify', 'verify-page'],
    ])('%s renders the correct page', (pathname, testId) => {
      vi.stubGlobal('location', { pathname, search: '' });
      render(<App />);
      expect(screen.getByTestId(testId)).toBeTruthy();
    });

    it('/ renders the menu', () => {
      vi.stubGlobal('location', { pathname: '/', search: '' });
      render(<App />);
      expect(screen.getByTestId('menu-page')).toBeTruthy();
    });

    it('unknown paths render the menu', () => {
      vi.stubGlobal('location', { pathname: '/not-a-real-page', search: '' });
      render(<App />);
      expect(screen.getByTestId('menu-page')).toBeTruthy();
    });

    it('direct /game access renders the menu — game state cannot be restored from URL', () => {
      vi.stubGlobal('location', { pathname: '/game', search: '' });
      render(<App />);
      expect(screen.queryByTestId('game-page')).toBeNull();
      expect(screen.getByTestId('menu-page')).toBeTruthy();
    });

    it('normalises trailing slash: /privacy/ renders PrivacyPage', () => {
      vi.stubGlobal('location', { pathname: '/privacy/', search: '' });
      render(<App />);
      expect(screen.getByTestId('privacy-page')).toBeTruthy();
    });

    it('normalises case: /LEADERBOARD renders LeaderboardPage', () => {
      vi.stubGlobal('location', { pathname: '/LEADERBOARD', search: '' });
      render(<App />);
      expect(screen.getByTestId('leaderboard-page')).toBeTruthy();
    });
  });

  describe('navigate() — URL synchronisation', () => {
    it('pushes /how-to-play to history and renders RulesPage', () => {
      const pushState = vi.spyOn(window.history, 'pushState');
      render(<App />);
      act(() => capturedMenuProps.onShowRules());
      expect(pushState).toHaveBeenCalledWith(null, '', '/how-to-play');
      expect(screen.getByTestId('rules-page')).toBeTruthy();
    });

    it('pushes /leaderboard to history and renders LeaderboardPage', () => {
      const pushState = vi.spyOn(window.history, 'pushState');
      render(<App />);
      act(() => capturedMenuProps.onShowLeaderboard());
      expect(pushState).toHaveBeenCalledWith(null, '', '/leaderboard');
      expect(screen.getByTestId('leaderboard-page')).toBeTruthy();
    });

    it('pushes /sign-in to history and renders SignInPage', () => {
      const pushState = vi.spyOn(window.history, 'pushState');
      render(<App />);
      act(() => capturedMenuProps.onSignIn());
      expect(pushState).toHaveBeenCalledWith(null, '', '/sign-in');
      expect(screen.getByTestId('signin-page')).toBeTruthy();
    });

    it('pushes /game to history when a game is started', () => {
      const pushState = vi.spyOn(window.history, 'pushState');
      render(<App />);
      act(() => capturedMenuProps.onStartGame('defenders', 'karl'));
      expect(pushState).toHaveBeenCalledWith(null, '', '/game');
      expect(screen.getByTestId('game-page')).toBeTruthy();
    });
  });

  describe('popstate handler', () => {
    it('renders the correct view when browser navigates to a known path', async () => {
      render(<App />);
      expect(screen.getByTestId('menu-page')).toBeTruthy();

      window.history.pushState(null, '', '/leaderboard');
      await act(async () => {
        window.dispatchEvent(new PopStateEvent('popstate', { state: null }));
      });

      expect(screen.getByTestId('leaderboard-page')).toBeTruthy();
    });

    it('renders menu for unknown paths via popstate', async () => {
      render(<App />);

      window.history.pushState(null, '', '/does-not-exist');
      await act(async () => {
        window.dispatchEvent(new PopStateEvent('popstate', { state: null }));
      });

      expect(screen.getByTestId('menu-page')).toBeTruthy();
    });

    it('clears in-progress flag on back so forward to /game shows menu, not a stale game', async () => {
      render(<App />);

      // Start a game.
      act(() => capturedMenuProps.onStartGame('defenders', 'karl'));
      expect(screen.getByTestId('game-page')).toBeTruthy();

      // Browser back to /.
      window.history.pushState(null, '', '/');
      await act(async () => {
        window.dispatchEvent(new PopStateEvent('popstate', { state: null }));
      });
      expect(screen.getByTestId('menu-page')).toBeTruthy();

      // Browser forward to /game — no game in progress; should redirect to menu.
      const replaceState = vi.spyOn(window.history, 'replaceState');
      window.history.pushState(null, '', '/game');
      await act(async () => {
        window.dispatchEvent(new PopStateEvent('popstate', { state: null }));
      });

      expect(screen.queryByTestId('game-page')).toBeNull();
      expect(screen.getByTestId('menu-page')).toBeTruthy();
      expect(replaceState).toHaveBeenCalledWith(null, '', '/');
    });
  });
});

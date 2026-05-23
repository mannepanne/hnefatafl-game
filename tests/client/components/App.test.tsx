// ABOUT: Tests for App mount behaviour — verifies fetchCurrentUser is skipped during the verify flow.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render } from '@testing-library/react';

vi.mock('@/client/pages/MenuPage', () => ({ default: () => null }));
vi.mock('@/client/pages/GamePage', () => ({ default: () => null }));
vi.mock('@/client/pages/RulesPage', () => ({ default: () => null }));
vi.mock('@/client/pages/PrivacyPage', () => ({ default: () => null }));
vi.mock('@/client/pages/SignInPage', () => ({ default: () => null }));
vi.mock('@/client/pages/VerifyPage', () => ({ default: () => null }));
vi.mock('@/client/pages/LeaderboardPage', () => ({ default: () => null }));
vi.mock('@/client/pages/ProfilePage', () => ({ default: () => null }));
vi.mock('@/client/pages/PlaceholderPage', () => ({ default: () => null }));

vi.mock('@/client/lib/api', () => ({
  fetchCurrentUser: vi.fn(),
}));

import { fetchCurrentUser } from '@/client/lib/api';
import { App } from '@/client/App';

describe('App', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('skips fetchCurrentUser when initial path is /auth/verify', () => {
    vi.stubGlobal('location', { pathname: '/auth/verify', search: '', href: 'http://localhost/auth/verify' });

    render(<App />);

    expect(vi.mocked(fetchCurrentUser)).not.toHaveBeenCalled();
  });

  it('calls fetchCurrentUser on initial mount at the menu', () => {
    vi.stubGlobal('location', { pathname: '/', search: '', href: 'http://localhost/' });
    vi.mocked(fetchCurrentUser).mockResolvedValue(null);

    render(<App />);

    expect(vi.mocked(fetchCurrentUser)).toHaveBeenCalledOnce();
  });
});

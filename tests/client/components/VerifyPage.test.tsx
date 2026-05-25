// ABOUT: Component tests for VerifyPage — loading state, success and failure flows.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';

vi.mock('../../../src/client/lib/api', () => ({
  fetchCurrentUser: vi.fn(),
}));

import { fetchCurrentUser } from '../../../src/client/lib/api';
import VerifyPage from '../../../src/client/pages/VerifyPage';

const mockFetchCurrentUser = vi.mocked(fetchCurrentUser);

function stubLocation(search: string) {
  vi.stubGlobal('location', { search, pathname: '/auth/verify', href: `http://localhost/auth/verify${search}` });
}

describe('VerifyPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('fetch', vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('renders "Signing in…" loading state', () => {
    stubLocation('?token=abc123');
    vi.mocked(fetch).mockResolvedValue(new Response());
    mockFetchCurrentUser.mockResolvedValue(null);

    render(<VerifyPage onSuccess={vi.fn()} onFailure={vi.fn()} />);

    expect(screen.getByText(/signing in/i)).toBeInTheDocument();
  });

  it('calls onSuccess with user when verify and fetchCurrentUser both succeed', async () => {
    stubLocation('?token=validtoken');
    vi.mocked(fetch).mockResolvedValue(new Response());
    const user = { userId: 'u1', displayName: 'viking_abc123', email: 'u1@example.com' };
    mockFetchCurrentUser.mockResolvedValue(user);

    const onSuccess = vi.fn();
    render(<VerifyPage onSuccess={onSuccess} onFailure={vi.fn()} />);

    await waitFor(() => expect(onSuccess).toHaveBeenCalledWith(user));
    expect(vi.mocked(fetch)).toHaveBeenCalledWith(
      '/api/auth/verify?token=validtoken',
      { redirect: 'follow' },
    );
  });

  it('calls onFailure when fetchCurrentUser returns null (token already consumed)', async () => {
    stubLocation('?token=staletoken');
    vi.mocked(fetch).mockResolvedValue(new Response());
    mockFetchCurrentUser.mockResolvedValue(null);

    const onFailure = vi.fn();
    render(<VerifyPage onSuccess={vi.fn()} onFailure={onFailure} />);

    await waitFor(() => expect(onFailure).toHaveBeenCalled());
  });

  it('calls onFailure when fetch throws (network error)', async () => {
    stubLocation('?token=validtoken');
    vi.mocked(fetch).mockRejectedValue(new Error('network error'));

    const onFailure = vi.fn();
    render(<VerifyPage onSuccess={vi.fn()} onFailure={onFailure} />);

    await waitFor(() => expect(onFailure).toHaveBeenCalled());
  });

  it('calls onFailure immediately when no token in URL', async () => {
    stubLocation('');

    const onFailure = vi.fn();
    render(<VerifyPage onSuccess={vi.fn()} onFailure={onFailure} />);

    await waitFor(() => expect(onFailure).toHaveBeenCalled());
  });
});

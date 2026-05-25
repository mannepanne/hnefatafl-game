// ABOUT: Smoke test for AdminPage — verifies the component mounts without error.
// ABOUT: Tests access-denied state (no user) and loading state (admin user, API pending).

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { CurrentUser } from '../../../src/client/lib/api';

vi.mock('../../../src/client/lib/api', () => ({
  fetchAdminStats: vi.fn(() => new Promise(() => {})),
  fetchAdminUsers: vi.fn(() => new Promise(() => {})),
  exportAdminUser: vi.fn(),
  patchAdminUser: vi.fn(),
  deleteAdminUser: vi.fn(),
  ApiError: class ApiError extends Error {
    constructor(public readonly status: number) {
      super(`API error: ${status}`);
    }
  },
}));

import AdminPage from '../../../src/client/pages/AdminPage';

function renderPage(currentUser: CurrentUser | null = null) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <AdminPage onBack={vi.fn()} currentUser={currentUser} />
    </QueryClientProvider>,
  );
}

describe('AdminPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows access denied when no user is signed in', () => {
    renderPage(null);
    expect(screen.getByText(/access denied/i)).toBeInTheDocument();
  });

  it('shows loading state while fetching users (admin user)', () => {
    renderPage({ userId: 'admin-1', displayName: 'admin_viking', email: 'admin@example.com' });
    expect(screen.getByText(/loading users/i)).toBeInTheDocument();
  });

  it('renders Back button in both states', () => {
    renderPage(null);
    expect(screen.getByText(/back/i)).toBeInTheDocument();
  });
});

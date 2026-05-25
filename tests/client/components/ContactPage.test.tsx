// ABOUT: Smoke test for ContactPage — verifies the component mounts without error.
// ABOUT: Tests guest state (no user) and pre-filled email state (signed-in user).

import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { CurrentUser } from '../../../src/client/lib/api';

vi.mock('../../../src/client/lib/api', () => ({
  sendContactMessage: vi.fn(),
}));

import ContactPage from '../../../src/client/pages/ContactPage';

function renderPage(currentUser: CurrentUser | null = null) {
  return render(<ContactPage onBack={vi.fn()} currentUser={currentUser} />);
}

describe('ContactPage', () => {
  it('renders the contact form for a guest user', () => {
    renderPage(null);
    expect(screen.getByRole('heading', { name: /contact/i })).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/your@email\.com/i)).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/your message/i)).toBeInTheDocument();
  });

  it('pre-fills email field for a signed-in user', () => {
    renderPage({ userId: 'u1', displayName: 'test_viking', email: 'test@example.com' });
    const emailInput = screen.getByPlaceholderText(/your@email\.com/i) as HTMLInputElement;
    expect(emailInput.value).toBe('test@example.com');
  });

  it('renders Back button', () => {
    renderPage(null);
    expect(screen.getByText(/back to menu/i)).toBeInTheDocument();
  });

  it('submit button is disabled when Turnstile token is absent', () => {
    renderPage(null);
    const submitBtn = screen.getByRole('button', { name: /send message/i });
    expect(submitBtn).toBeDisabled();
  });
});

// ABOUT: Magic-link verification page — completes sign-in via JS fetch so the Worker receives the token.
// ABOUT: Cloudflare's SPA routing intercepts navigation requests before the Worker; JS fetch bypasses this.

import { useEffect } from 'react';
import { fetchCurrentUser } from '@/client/lib/api';
import type { CurrentUser } from '@/client/lib/api';

interface VerifyPageProps {
  onSuccess: (user: CurrentUser) => void;
  onFailure: () => void;
}

export default function VerifyPage({ onSuccess, onFailure }: VerifyPageProps) {
  useEffect(() => {
    const token = new URLSearchParams(window.location.search).get('token');

    if (!token) {
      onFailure();
      return;
    }

    fetch(`/api/auth/verify?token=${encodeURIComponent(token)}`, { redirect: 'follow' })
      .then(() => fetchCurrentUser())
      .then(user => {
        if (user) {
          onSuccess(user);
        } else {
          onFailure();
        }
      })
      .catch(() => onFailure());
  }, []);

  return (
    <div
      className="min-h-screen bg-[#f5f0e8] flex flex-col items-center justify-center px-4"
      style={{ fontFamily: 'Cinzel, serif' }}
    >
      <div className="text-center">
        <p className="text-[#8b7a68] text-xs tracking-[0.2em] uppercase">Signing in…</p>
      </div>
    </div>
  );
}

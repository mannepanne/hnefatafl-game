// ABOUT: Contact form page — email/message form with Cloudflare Turnstile bot protection.
// ABOUT: Pre-fills email for signed-in users; Turnstile token required before submission.

import { useState, useEffect, useRef } from 'react';
import type { CurrentUser } from '@/client/lib/api';
import { sendContactMessage } from '@/client/lib/api';

declare global {
  interface Window {
    turnstile?: {
      render: (
        container: HTMLElement,
        options: {
          sitekey: string;
          size?: 'normal' | 'compact' | 'flexible';
          callback: (token: string) => void;
          'expired-callback'?: () => void;
          'error-callback'?: () => void;
        },
      ) => string;
      reset: (widgetId: string) => void;
    };
  }
}

interface ContactPageProps {
  onBack: () => void;
  onShowPrivacy?: () => void;
  currentUser: CurrentUser | null;
}

export default function ContactPage({ onBack, onShowPrivacy, currentUser }: ContactPageProps) {
  const [email, setEmail] = useState(currentUser?.email ?? '');
  const [message, setMessage] = useState('');
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetId = useRef<string | null>(null);

  const siteKey = import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined;

  useEffect(() => {
    if (!siteKey) return;

    const renderWidget = () => {
      if (!containerRef.current || !window.turnstile) return;
      widgetId.current = window.turnstile.render(containerRef.current, {
        sitekey: siteKey,
        size: 'flexible',
        callback: (token) => setTurnstileToken(token),
        'expired-callback': () => setTurnstileToken(null),
        'error-callback': () => setTurnstileToken(null),
      });
    };

    if (window.turnstile) {
      renderWidget();
    } else {
      const existing = document.querySelector('script[src*="turnstile"]');
      if (existing) {
        existing.addEventListener('load', renderWidget, { once: true });
      } else {
        const script = document.createElement('script');
        script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
        script.async = true;
        script.defer = true;
        script.onload = renderWidget;
        document.head.appendChild(script);
      }
    }
  }, [siteKey]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!turnstileToken) return;
    setError(null);
    setLoading(true);

    const result = await sendContactMessage({
      email: email.trim(),
      message: message.trim(),
      turnstileToken,
    });

    setLoading(false);

    if ('error' in result) {
      setError(result.error);
      if (widgetId.current && window.turnstile) {
        window.turnstile.reset(widgetId.current);
        setTurnstileToken(null);
      }
      return;
    }

    setSubmitted(true);
  };

  if (submitted) {
    return (
      <div
        className="min-h-screen bg-[#f5f0e8] flex flex-col items-center justify-center px-4"
        style={{ fontFamily: 'Cinzel, serif' }}
      >
        <div className="max-w-sm w-full text-center">
          <h1 className="text-2xl font-bold tracking-[0.1em] text-[#3a2a1a] mb-4">Message sent</h1>
          <p className="text-[#5a4a3a] text-sm leading-relaxed mb-6" style={{ fontFamily: 'Cormorant Garamond, serif' }}>
            Thank you for getting in touch. I'll get back to you as soon as I can.
          </p>
          {onShowPrivacy && (
            <p className="text-xs text-[#8b7a68] mb-8" style={{ fontFamily: 'Cormorant Garamond, serif' }}>
              Your message is handled in accordance with the{' '}
              <button
                onClick={onShowPrivacy}
                className="underline hover:text-[#3a2a1a] transition-colors"
              >
                Privacy Policy
              </button>
              .
            </p>
          )}
          <button
            onClick={onBack}
            className="text-[#8b7a68] hover:text-[#3a2a1a] text-xs tracking-[0.2em] uppercase transition-colors"
          >
            &larr; Back to menu
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className="min-h-screen bg-[#f5f0e8] flex flex-col items-center justify-center px-4"
      style={{ fontFamily: 'Cinzel, serif' }}
    >
      <div className="max-w-sm w-full">
        <div className="text-center mb-8">
          <h1 className="text-2xl font-bold tracking-[0.1em] text-[#3a2a1a] mb-2">Contact</h1>
          <p className="text-[#8b7a68] text-xs tracking-[0.15em] uppercase">
            Send a message
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1">
            <label
              htmlFor="contact-email"
              className="block text-xs tracking-[0.15em] uppercase text-[#8b7a68]"
              style={{ fontFamily: 'Cinzel, serif' }}
            >
              Your email
            </label>
            <input
              id="contact-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="your@email.com"
              required
              disabled={loading}
              className="w-full px-4 py-3 bg-white border border-[#c8b89a] rounded text-[#3a2a1a] text-sm placeholder-[#b8a888] focus:outline-none focus:border-[#8b6914] disabled:opacity-60"
              style={{ fontFamily: 'Cormorant Garamond, serif', fontSize: '16px' }}
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="contact-message"
              className="block text-xs tracking-[0.15em] uppercase text-[#8b7a68]"
              style={{ fontFamily: 'Cinzel, serif' }}
            >
              Message
            </label>
            <div className="relative">
              <textarea
                id="contact-message"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Your message…"
                required
                disabled={loading}
                rows={5}
                maxLength={5000}
                className="w-full px-4 py-3 bg-white border border-[#c8b89a] rounded text-[#3a2a1a] text-sm placeholder-[#b8a888] focus:outline-none focus:border-[#8b6914] disabled:opacity-60 resize-none"
                style={{ fontFamily: 'Cormorant Garamond, serif', fontSize: '16px' }}
              />
              <span
                className="absolute bottom-2 right-3 text-xs text-[#b8a888] pointer-events-none"
                style={{ fontFamily: 'Cormorant Garamond, serif' }}
              >
                {message.length} / 5000
              </span>
            </div>
          </div>

          {siteKey ? (
            <div ref={containerRef} className="w-full" />
          ) : (
            <p className="text-xs text-[#8b7a68]" style={{ fontFamily: 'Cormorant Garamond, serif' }}>
              Bot protection is not configured — contact form is currently unavailable.
            </p>
          )}

          {error && (
            <p
              role="alert"
              aria-live="assertive"
              className="text-sm text-red-700"
              style={{ fontFamily: 'Cormorant Garamond, serif' }}
            >
              {error === 'rate_limit_exceeded'
                ? 'Too many messages. Please wait before trying again.'
                : error === 'turnstile_failed'
                  ? 'Bot check failed. Please try again.'
                  : 'Something went wrong. Please try again.'}
            </p>
          )}

          <button
            type="submit"
            disabled={loading || !email.trim() || !message.trim() || !turnstileToken}
            className="w-full py-3 bg-[#8b6914] hover:bg-[#7a5c10] disabled:opacity-50 disabled:cursor-not-allowed text-[#f5f0e8] text-xs tracking-[0.2em] uppercase transition-colors rounded"
          >
            {loading ? 'Sending…' : 'Send message'}
          </button>
        </form>

        <div className="mt-6 text-center">
          <button
            onClick={onBack}
            className="text-[#8b7a68] hover:text-[#3a2a1a] text-xs tracking-[0.2em] uppercase transition-colors"
          >
            &larr; Back to menu
          </button>
        </div>
      </div>
    </div>
  );
}

// ABOUT: Privacy policy page — covers accounts, contact form, session cookie, and game results.
// ABOUT: All data practices for anonymous and signed-in users.

import { Button } from '@/client/components/ui/button';
import { ScrollArea } from '@/client/components/ui/scroll-area';

interface PrivacyPageProps {
  onBack: () => void;
}

export default function PrivacyPage({ onBack }: PrivacyPageProps) {
  return (
    <div className="min-h-screen bg-[#f5f0e8] flex flex-col" style={{ fontFamily: 'Cinzel, serif' }}>
      {/* Header */}
      <div className="flex-none flex items-center justify-between px-4 py-3 border-b border-[#c4b8a8]">
        <button
          onClick={onBack}
          className="text-[#8b7a68] hover:text-[#3a2a1a] transition-colors text-sm tracking-wider uppercase"
        >
          &larr; Back
        </button>
        <h1 className="text-[#3a2a1a] text-sm tracking-[0.2em] uppercase font-semibold">
          Privacy Policy
        </h1>
        <div className="w-16" />
      </div>

      <ScrollArea className="flex-1">
        <div className="max-w-2xl mx-auto px-6 py-8 space-y-8" style={{ fontFamily: 'Cormorant Garamond, serif' }}>
          <section>
            <p className="text-[#8b7a68] text-sm tracking-wider uppercase mb-4" style={{ fontFamily: 'Cinzel, serif' }}>
              Last Updated &middot; 25 May 2026
            </p>
          </section>

          {/* Who we are */}
          <section>
            <h2 className="text-[#8b4513] text-xl tracking-wider mb-3" style={{ fontFamily: 'Cinzel, serif' }}>
              Who We Are
            </h2>
            <p className="text-[#5c4a38] leading-relaxed text-base">
              Hnefatafl is a personal project &mdash; a digital recreation of the ancient Viking board game,
              built for the pure joy of strategy and Norse history. It is not a commercial product.
              There is no company behind it, no marketing department, and no interest in monetising your data.
            </p>
          </section>

          <div className="h-px bg-gradient-to-r from-transparent via-[#c4b8a8] to-transparent" />

          {/* Accounts and personal data */}
          <section>
            <h2 className="text-[#8b4513] text-xl tracking-wider mb-3" style={{ fontFamily: 'Cinzel, serif' }}>
              Accounts and Personal Data
            </h2>
            <p className="text-[#5c4a38] leading-relaxed text-base mb-3">
              You can play anonymously without providing any personal information. Optionally, you may
              create an account using your email address. Accounts are used solely to track your personal
              game statistics and enable leaderboard participation.
            </p>
            <p className="text-[#5c4a38] leading-relaxed text-base">
              Sign-in is via a one-time magic link sent to your email address. We store your email
              address, a display name derived from it, and the results of any games you play while
              signed in. No passwords are stored.
            </p>
          </section>

          <div className="h-px bg-gradient-to-r from-transparent via-[#c4b8a8] to-transparent" />

          {/* What data we collect */}
          <section>
            <h2 className="text-[#8b4513] text-xl tracking-wider mb-3" style={{ fontFamily: 'Cinzel, serif' }}>
              What Data We Collect and Why
            </h2>
            <p className="text-[#5c4a38] leading-relaxed text-base mb-3">
              <strong>Anonymous users:</strong> A site-wide counter of games played. This is a single integer
              &mdash; no individual game, device, or session is identified. Your IP address is temporarily
              noted to enforce a rate limit on this counter; it is never stored beyond that window.
            </p>
            <p className="text-[#5c4a38] leading-relaxed text-base mb-3">
              <strong>Signed-in users:</strong> Your email address, a display name, and the results of
              games you play (outcome, side, difficulty, duration, move count). This data is stored in
              Cloudflare D1 and is used to show your personal statistics.
            </p>
            <p className="text-[#5c4a38] leading-relaxed text-base">
              We also use Cloudflare Web Analytics for anonymous page-view statistics (referring page,
              approximate country, browser type &mdash; all in aggregate, no individual identification).
            </p>
          </section>

          <div className="h-px bg-gradient-to-r from-transparent via-[#c4b8a8] to-transparent" />

          {/* Contact form */}
          <section>
            <h2 className="text-[#8b4513] text-xl tracking-wider mb-3" style={{ fontFamily: 'Cinzel, serif' }}>
              Contact Form
            </h2>
            <p className="text-[#5c4a38] leading-relaxed text-base mb-3">
              When you use the contact form, your email address and message are delivered to the
              maintainer via email. Your email address is set as a <em>Reply-To</em> header so the
              maintainer can reply to you directly.
            </p>
            <p className="text-[#5c4a38] leading-relaxed text-base mb-3">
              <strong>Your email address and message content are not stored in our database.</strong> They
              exist only in the email that is sent. Once the email is delivered, no copy is retained by
              this service.
            </p>
            <p className="text-[#5c4a38] leading-relaxed text-base">
              The contact form uses Cloudflare Turnstile for bot protection. Your IP address is used
              for rate limiting (maximum 3 submissions per hour) and is not stored beyond that window.
            </p>
          </section>

          <div className="h-px bg-gradient-to-r from-transparent via-[#c4b8a8] to-transparent" />

          {/* What we do not collect */}
          <section>
            <h2 className="text-[#8b4513] text-xl tracking-wider mb-3" style={{ fontFamily: 'Cinzel, serif' }}>
              What We Do Not Collect
            </h2>
            <p className="text-[#5c4a38] leading-relaxed text-base">
              We do not use cross-site tracking or personal profiling. We do not collect device
              fingerprints or browsing habits beyond this site. We do not sell or share your data with
              third parties. All game logic runs in your browser; move history is never sent to a server.
            </p>
          </section>

          <div className="h-px bg-gradient-to-r from-transparent via-[#c4b8a8] to-transparent" />

          {/* Cookies and session */}
          <section>
            <h2 className="text-[#8b4513] text-xl tracking-wider mb-3" style={{ fontFamily: 'Cinzel, serif' }}>
              Cookies and Session
            </h2>
            <p className="text-[#5c4a38] leading-relaxed text-base mb-3">
              <strong>Anonymous users:</strong> No cookies are set.
            </p>
            <p className="text-[#5c4a38] leading-relaxed text-base">
              <strong>Signed-in users:</strong> A session cookie named <code className="font-mono text-sm">hs</code> is
              set on sign-in. It is <code className="font-mono text-sm">HttpOnly</code>, <code className="font-mono text-sm">Secure</code>,
              and <code className="font-mono text-sm">SameSite=Lax</code> &mdash; not accessible to JavaScript and not
              sent on cross-site requests. It persists for 90 days (renewed automatically on activity)
              and is cleared on sign-out. No third-party cookies are used.
            </p>
          </section>

          <div className="h-px bg-gradient-to-r from-transparent via-[#c4b8a8] to-transparent" />

          {/* How data is stored */}
          <section>
            <h2 className="text-[#8b4513] text-xl tracking-wider mb-3" style={{ fontFamily: 'Cinzel, serif' }}>
              How Data Is Stored
            </h2>
            <p className="text-[#5c4a38] leading-relaxed text-base">
              All data is stored within Cloudflare infrastructure (D1 database and KV store).
              One-time sign-in tokens are held in KV and expire after 15 minutes. Rate-limit records
              also expire automatically. No data is stored outside Cloudflare.
            </p>
          </section>

          <div className="h-px bg-gradient-to-r from-transparent via-[#c4b8a8] to-transparent" />

          {/* Your rights and account deletion */}
          <section>
            <h2 className="text-[#8b4513] text-xl tracking-wider mb-3" style={{ fontFamily: 'Cinzel, serif' }}>
              Your Rights and Account Deletion
            </h2>
            <p className="text-[#5c4a38] leading-relaxed text-base mb-3">
              You may request deletion of your account and all associated data at any time. Deletion
              permanently removes your email address, display name, and all game results.
            </p>
            <p className="text-[#5c4a38] leading-relaxed text-base">
              To delete your account, contact{' '}
              <a
                href="mailto:magnus.hultberg@gmail.com"
                className="text-[#8b4513] hover:underline"
              >
                magnus.hultberg@gmail.com
              </a>
              . A self-service deletion button will be added in a future update.
            </p>
          </section>

          <div className="h-px bg-gradient-to-r from-transparent via-[#c4b8a8] to-transparent" />

          {/* Advertising */}
          <section>
            <h2 className="text-[#8b4513] text-xl tracking-wider mb-3" style={{ fontFamily: 'Cinzel, serif' }}>
              Advertising
            </h2>
            <p className="text-[#5c4a38] leading-relaxed text-base">
              We may in the future display simple advertisements to help support the running costs
              of this project. If we do, these will be contextual and non-personalised &mdash;
              they will never be targeted based on browsing history or any personal data.
            </p>
          </section>

          <div className="h-px bg-gradient-to-r from-transparent via-[#c4b8a8] to-transparent" />

          {/* Changes */}
          <section>
            <h2 className="text-[#8b4513] text-xl tracking-wider mb-3" style={{ fontFamily: 'Cinzel, serif' }}>
              Changes to This Policy
            </h2>
            <p className="text-[#5c4a38] leading-relaxed text-base">
              This policy will be updated when new data practices are introduced. The &ldquo;Last Updated&rdquo;
              date above will reflect any revision.
            </p>
          </section>

          <div className="h-px bg-gradient-to-r from-transparent via-[#c4b8a8] to-transparent" />

          {/* Contact */}
          <section>
            <h2 className="text-[#8b4513] text-xl tracking-wider mb-3" style={{ fontFamily: 'Cinzel, serif' }}>
              Contact
            </h2>
            <p className="text-[#5c4a38] leading-relaxed text-base">
              Questions about this policy? Get in touch at{' '}
              <a
                href="mailto:magnus.hultberg@gmail.com"
                className="text-[#8b4513] hover:underline"
              >
                magnus.hultberg@gmail.com
              </a>
              .
            </p>
          </section>

          {/* Back button */}
          <div className="pt-4 pb-8">
            <Button
              onClick={onBack}
              className="w-full bg-[#8b4513] hover:bg-[#a0522d] text-[#f5f0e8] font-bold tracking-wider"
              style={{ fontFamily: 'Cinzel, serif' }}
            >
              Back to Menu
            </Button>
          </div>
        </div>
      </ScrollArea>
    </div>
  );
}

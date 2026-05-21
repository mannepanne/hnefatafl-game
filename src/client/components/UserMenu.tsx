// ABOUT: Signed-in state indicator: shows display name and a sign-out button.
// ABOUT: Rendered in the app shell for authenticated users.

import { signOut } from '@/client/lib/api';

interface UserMenuProps {
  displayName: string;
  onSignedOut: () => void;
}

export default function UserMenu({ displayName, onSignedOut }: UserMenuProps) {
  const handleSignOut = async () => {
    try {
      await signOut();
    } catch (err) {
      console.error('Sign out request failed:', err);
    }
    onSignedOut();
  };

  return (
    <div className="flex items-center gap-3">
      <span
        className="text-[#8b7a68] text-xs tracking-wider"
        style={{ fontFamily: 'Cinzel, serif' }}
      >
        {displayName}
      </span>
      <button
        onClick={handleSignOut}
        className="text-[#8b7a68] hover:text-[#3a2a1a] text-xs tracking-[0.2em] uppercase transition-colors"
        style={{ fontFamily: 'Cinzel, serif' }}
      >
        Sign Out
      </button>
    </div>
  );
}

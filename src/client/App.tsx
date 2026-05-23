// ABOUT: Top-level React component — state-machine SPA router.
// ABOUT: Navigation is a single AppView union; no router library needed.

import { useState, useEffect } from 'react';
import type { Side, Difficulty } from '@/shared/game/types';
import { type AppView, isPlaceholderView } from '@/client/state/appView';
import type { CurrentUser } from '@/client/lib/api';
import { fetchCurrentUser } from '@/client/lib/api';
import MenuPage from '@/client/pages/MenuPage';
import GamePage from '@/client/pages/GamePage';
import RulesPage from '@/client/pages/RulesPage';
import PrivacyPage from '@/client/pages/PrivacyPage';
import SignInPage from '@/client/pages/SignInPage';
import VerifyPage from '@/client/pages/VerifyPage';
import LeaderboardPage from '@/client/pages/LeaderboardPage';
import ProfilePage from '@/client/pages/ProfilePage';
import PlaceholderPage from '@/client/pages/PlaceholderPage';

interface GameConfig {
  side: Side;
  difficulty: Difficulty;
}

function getInitialView(): AppView {
  const path = window.location.pathname;
  if (path === '/privacy') return 'privacy';
  if (path === '/sign-in') return 'signin';
  if (path === '/auth/verify') return 'verifying';
  return 'menu';
}

export function App() {
  const [view, setView] = useState<AppView>(getInitialView);
  const [gameConfig, setGameConfig] = useState<GameConfig>({ side: 'defenders', difficulty: 'karl' });
  const [gameKey, setGameKey] = useState(0);
  const [currentUser, setCurrentUser] = useState<CurrentUser | null>(null);

  useEffect(() => {
    // Skip during verify flow — VerifyPage calls fetchCurrentUser itself after the token exchange.
    if (view === 'verifying') return;
    fetchCurrentUser()
      .then(user => setCurrentUser(user))
      .catch(() => setCurrentUser(null));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleStartGame = (side: Side, difficulty: Difficulty) => {
    setGameConfig({ side, difficulty });
    setGameKey(k => k + 1);
    setView('game');
  };

  if (view === 'game') {
    return (
      <GamePage
        key={gameKey}
        playerSide={gameConfig.side}
        difficulty={gameConfig.difficulty}
        currentUser={currentUser}
        onBackToMenu={() => setView('menu')}
      />
    );
  }

  if (view === 'rules') {
    return <RulesPage onBack={() => setView('menu')} />;
  }

  if (view === 'privacy') {
    return <PrivacyPage onBack={() => setView('menu')} />;
  }

  if (view === 'signin') {
    return <SignInPage onBack={() => setView('menu')} />;
  }

  if (view === 'verifying') {
    return (
      <VerifyPage
        onSuccess={(user) => {
          window.history.replaceState(null, '', '/');
          setCurrentUser(user);
          setView('menu');
        }}
        onFailure={() => {
          window.history.replaceState(null, '', '/sign-in?error=invalid');
          setView('signin');
        }}
      />
    );
  }

  if (view === 'leaderboard') {
    return (
      <LeaderboardPage
        onBack={() => setView('menu')}
        onShowProfile={() => setView('profile')}
        currentUser={currentUser}
      />
    );
  }

  if (view === 'profile') {
    return (
      <ProfilePage
        onBack={() => setView('menu')}
        onShowAdmin={() => setView('admin')}
        onSignedOut={() => { setCurrentUser(null); setView('menu'); }}
        onDisplayNameChanged={(name) => setCurrentUser(u => u ? { ...u, displayName: name } : null)}
      />
    );
  }

  if (isPlaceholderView(view)) {
    return <PlaceholderPage onBack={() => setView('menu')} />;
  }

  return (
    <MenuPage
      currentUser={currentUser}
      onStartGame={handleStartGame}
      onShowRules={() => setView('rules')}
      onShowPrivacy={() => setView('privacy')}
      onSignIn={() => setView('signin')}
      onSignedOut={() => setCurrentUser(null)}
      onShowLeaderboard={() => setView('leaderboard')}
      onShowProfile={() => setView('profile')}
    />
  );
}

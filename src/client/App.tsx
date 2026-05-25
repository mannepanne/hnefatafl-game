// ABOUT: Top-level React component — state-machine SPA router with URL synchronisation.
// ABOUT: Navigation is a single AppView union; history.pushState keeps the URL in sync.

import { useState, useEffect, useRef, useCallback } from 'react';
import type { Side, Difficulty } from '@/shared/game/types';
import { type AppView, VIEW_TO_PATH, PATH_TO_VIEW, normalizePath } from '@/client/state/appView';
import type { CurrentUser } from '@/client/lib/api';
import { fetchCurrentUser, recordGameResult } from '@/client/lib/api';
import { getPendingGameResult, clearPendingGameResult } from '@/client/lib/pendingGame';
import MenuPage from '@/client/pages/MenuPage';
import GamePage from '@/client/pages/GamePage';
import RulesPage from '@/client/pages/RulesPage';
import PrivacyPage from '@/client/pages/PrivacyPage';
import SignInPage from '@/client/pages/SignInPage';
import VerifyPage from '@/client/pages/VerifyPage';
import LeaderboardPage from '@/client/pages/LeaderboardPage';
import ProfilePage from '@/client/pages/ProfilePage';
import AdminPage from '@/client/pages/AdminPage';
import ContactPage from '@/client/pages/ContactPage';

interface GameConfig {
  side: Side;
  difficulty: Difficulty;
}

// /game requires active game state; direct URL navigation falls back to menu.
function viewForPath(path: string): AppView {
  const view = PATH_TO_VIEW[normalizePath(path)] ?? 'menu';
  return view === 'game' ? 'menu' : view;
}

function getInitialView(): AppView {
  return viewForPath(window.location.pathname);
}

export function App() {
  const [view, setView] = useState<AppView>(getInitialView);
  const [gameConfig, setGameConfig] = useState<GameConfig>({ side: 'defenders', difficulty: 'karl' });
  const [gameKey, setGameKey] = useState(0);
  const [currentUser, setCurrentUser] = useState<CurrentUser | null>(null);
  const gameInProgress = useRef(false);

  // Clean up URL if someone navigated directly to /game (no game state to restore).
  useEffect(() => {
    if (window.location.pathname === '/game') {
      window.history.replaceState(null, '', '/');
    }
  }, []);

  useEffect(() => {
    if (window.location.pathname === '/auth/verify') return;
    fetchCurrentUser()
      .then(user => setCurrentUser(user))
      .catch(() => setCurrentUser(null));
  }, []);

  // Handle browser back/forward buttons.
  useEffect(() => {
    const handlePopState = () => {
      const path = normalizePath(window.location.pathname);
      const nextView = PATH_TO_VIEW[path] ?? 'menu';
      if (nextView === 'game') {
        if (gameInProgress.current) {
          setView('game');
        } else {
          window.history.replaceState(null, '', '/');
          setView('menu');
        }
        return;
      }
      // Navigating away from a game via browser back/forward clears the in-progress flag.
      gameInProgress.current = false;
      setView(nextView);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigate = useCallback((newView: AppView) => {
    const path = VIEW_TO_PATH[newView];
    if (path) window.history.pushState(null, '', path);
    setView(newView);
  }, []);

  const handleStartGame = (side: Side, difficulty: Difficulty) => {
    setGameConfig({ side, difficulty });
    setGameKey(k => k + 1);
    gameInProgress.current = true;
    navigate('game');
  };

  const handleBackToMenu = () => {
    gameInProgress.current = false;
    navigate('menu');
  };

  if (view === 'game') {
    return (
      <GamePage
        key={gameKey}
        playerSide={gameConfig.side}
        difficulty={gameConfig.difficulty}
        currentUser={currentUser}
        onBackToMenu={handleBackToMenu}
      />
    );
  }

  if (view === 'rules') {
    return <RulesPage onBack={() => navigate('menu')} />;
  }

  if (view === 'privacy') {
    return <PrivacyPage onBack={() => navigate('menu')} onShowContact={() => navigate('contact')} />;
  }

  if (view === 'signin') {
    return <SignInPage onBack={() => navigate('menu')} />;
  }

  if (view === 'verifying') {
    return (
      <VerifyPage
        onSuccess={async (user) => {
          window.history.replaceState(null, '', '/');
          setCurrentUser(user);
          const pending = getPendingGameResult();
          clearPendingGameResult();
          if (pending) {
            setView('claiming');
            try {
              await recordGameResult({
                playerSide: pending.playerSide,
                winnerSide: pending.won
                  ? pending.playerSide
                  : pending.playerSide === 'attackers' ? 'defenders' : 'attackers',
                difficulty: pending.difficulty,
                durationSeconds: pending.durationSeconds,
                moveCount: pending.moveCount,
              });
            } catch (err: unknown) {
              console.error('Failed to claim pending game:', err);
            }
            navigate('profile');
          } else {
            navigate('menu');
          }
        }}
        onFailure={() => {
          window.history.replaceState(null, '', '/sign-in?error=invalid');
          setView('signin');
        }}
      />
    );
  }

  if (view === 'claiming') {
    return (
      <div
        className="min-h-screen bg-[#f5f0e8] flex flex-col items-center justify-center px-4"
        style={{ fontFamily: 'Cinzel, serif' }}
      >
        <p className="text-[#8b7a68] text-xs tracking-[0.2em] uppercase">
          Saving your battle to the chronicle…
        </p>
      </div>
    );
  }

  if (view === 'leaderboard') {
    return (
      <LeaderboardPage
        onBack={() => navigate('menu')}
        onShowProfile={() => navigate('profile')}
        currentUser={currentUser}
      />
    );
  }

  if (view === 'profile') {
    return (
      <ProfilePage
        onBack={() => navigate('menu')}
        onShowAdmin={() => navigate('admin')}
        onSignedOut={() => { setCurrentUser(null); navigate('menu'); }}
        onDisplayNameChanged={(name) => setCurrentUser(u => u ? { ...u, displayName: name } : null)}
      />
    );
  }

  if (view === 'admin') {
    return <AdminPage onBack={() => navigate('menu')} currentUser={currentUser} />;
  }

  if (view === 'contact') {
    return <ContactPage onBack={() => navigate('menu')} onShowPrivacy={() => navigate('privacy')} currentUser={currentUser} />;
  }

  return (
    <MenuPage
      currentUser={currentUser}
      onStartGame={handleStartGame}
      onShowRules={() => navigate('rules')}
      onShowPrivacy={() => navigate('privacy')}
      onSignIn={() => navigate('signin')}
      onShowLeaderboard={() => navigate('leaderboard')}
      onShowProfile={() => navigate('profile')}
      onShowContact={() => navigate('contact')}
    />
  );
}

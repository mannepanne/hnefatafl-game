// ABOUT: Tests for AppView union, isPlaceholderView helper, URL routing maps, and normalizePath.

import { describe, it, expect } from 'vitest';
import { isPlaceholderView, VIEW_TO_PATH, PATH_TO_VIEW, normalizePath, type AppView } from '../../../src/client/state/appView';

const REAL_VIEWS: AppView[] = ['menu', 'game', 'rules', 'privacy', 'signin', 'verifying', 'leaderboard', 'profile', 'admin'];
const PLACEHOLDER_VIEWS: AppView[] = ['contact'];

describe('isPlaceholderView', () => {
  it.each(REAL_VIEWS)('returns false for real view: %s', view => {
    expect(isPlaceholderView(view)).toBe(false);
  });

  it.each(PLACEHOLDER_VIEWS)('returns true for placeholder view: %s', view => {
    expect(isPlaceholderView(view)).toBe(true);
  });
});

describe('VIEW_TO_PATH', () => {
  it('maps menu to /', () => expect(VIEW_TO_PATH.menu).toBe('/'));
  it('maps rules to /how-to-play', () => expect(VIEW_TO_PATH.rules).toBe('/how-to-play'));
  it('maps privacy to /privacy', () => expect(VIEW_TO_PATH.privacy).toBe('/privacy'));
  it('maps leaderboard to /leaderboard', () => expect(VIEW_TO_PATH.leaderboard).toBe('/leaderboard'));
  it('maps signin to /sign-in', () => expect(VIEW_TO_PATH.signin).toBe('/sign-in'));
  it('maps profile to /profile', () => expect(VIEW_TO_PATH.profile).toBe('/profile'));
  it('maps game to /game', () => expect(VIEW_TO_PATH.game).toBe('/game'));

  it('has no entry for verifying (transient auth flow, not bookmarkable)', () => {
    expect(VIEW_TO_PATH.verifying).toBeUndefined();
  });

  it('maps admin to /admin', () => expect(VIEW_TO_PATH.admin).toBe('/admin'));

  it('has no entry for placeholder views', () => {
    expect(VIEW_TO_PATH.contact).toBeUndefined();
  });

  it('PATH_TO_VIEW and VIEW_TO_PATH are consistent inverses for navigable views', () => {
    for (const [view, path] of Object.entries(VIEW_TO_PATH) as [AppView, string][]) {
      expect(PATH_TO_VIEW[path]).toBe(view);
    }
  });
});

describe('PATH_TO_VIEW', () => {
  it('maps / to menu', () => expect(PATH_TO_VIEW['/']).toBe('menu'));
  it('maps /how-to-play to rules', () => expect(PATH_TO_VIEW['/how-to-play']).toBe('rules'));
  it('maps /privacy to privacy', () => expect(PATH_TO_VIEW['/privacy']).toBe('privacy'));
  it('maps /leaderboard to leaderboard', () => expect(PATH_TO_VIEW['/leaderboard']).toBe('leaderboard'));
  it('maps /sign-in to signin', () => expect(PATH_TO_VIEW['/sign-in']).toBe('signin'));
  it('maps /profile to profile', () => expect(PATH_TO_VIEW['/profile']).toBe('profile'));
  it('maps /game to game', () => expect(PATH_TO_VIEW['/game']).toBe('game'));
  it('maps /auth/verify to verifying', () => expect(PATH_TO_VIEW['/auth/verify']).toBe('verifying'));
});

describe('normalizePath', () => {
  it('preserves / unchanged', () => expect(normalizePath('/')).toBe('/'));
  it('strips trailing slash', () => expect(normalizePath('/privacy/')).toBe('/privacy'));
  it('lowercases the path', () => expect(normalizePath('/LEADERBOARD')).toBe('/leaderboard'));
  it('strips trailing slash and lowercases', () => expect(normalizePath('/How-To-Play/')).toBe('/how-to-play'));
  it('does not strip the root slash', () => expect(normalizePath('/')).toBe('/'));
});

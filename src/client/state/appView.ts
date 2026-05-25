// ABOUT: AppView union type — the single source of truth for top-level navigation state.
// ABOUT: Navigation is driven by useState in App.tsx; VIEW_TO_PATH/PATH_TO_VIEW sync the URL.

export type AppView =
  | 'menu'
  | 'game'
  | 'rules'
  | 'privacy'
  | 'leaderboard'
  | 'signin'
  | 'verifying'
  | 'contact'
  | 'profile'
  | 'admin';

// Views that are not yet implemented — renders a "coming soon" placeholder.
const PLACEHOLDER_VIEWS: ReadonlySet<AppView> = new Set<AppView>([]);

export function isPlaceholderView(view: AppView): boolean {
  return PLACEHOLDER_VIEWS.has(view);
}

// Canonical URL path for each navigable view. Views without an entry
// (verifying) have no addressable URL of their own.
export const VIEW_TO_PATH: Partial<Record<AppView, string>> = {
  menu: '/',
  rules: '/how-to-play',
  privacy: '/privacy',
  leaderboard: '/leaderboard',
  signin: '/sign-in',
  profile: '/profile',
  game: '/game',
  admin: '/admin',
  contact: '/contact',
};

// Reverse map: URL path → AppView. Unknown paths fall back to 'menu' in App.tsx.
export const PATH_TO_VIEW: Record<string, AppView> = {
  '/': 'menu',
  '/how-to-play': 'rules',
  '/privacy': 'privacy',
  '/leaderboard': 'leaderboard',
  '/sign-in': 'signin',
  '/profile': 'profile',
  '/game': 'game',
  '/auth/verify': 'verifying',
  '/admin': 'admin',
  '/contact': 'contact',
};

// Normalises a raw pathname before lookup: lowercases and strips trailing slash (except '/').
export function normalizePath(path: string): string {
  const lower = path.toLowerCase();
  return lower.length > 1 ? lower.replace(/\/$/, '') : lower;
}

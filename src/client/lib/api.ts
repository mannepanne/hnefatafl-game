// ABOUT: Typed fetch wrappers for the Worker API.
// ABOUT: Centralises base URL handling and response parsing.

export interface CurrentUser {
  userId: string;
  displayName: string;
}

export interface GameRecord {
  playerSide: 'attackers' | 'defenders';
  winnerSide: 'attackers' | 'defenders';
  difficulty: 'thrall' | 'karl' | 'jarl';
  durationSeconds: number;
  moveCount: number;
}

export async function fetchCurrentUser(): Promise<CurrentUser | null> {
  const res = await fetch('/api/auth/me');
  if (res.status === 401) return null;
  if (!res.ok) return null;
  const data = (await res.json()) as { userId: string; displayName: string };
  return data;
}

export async function recordGameResult(record: GameRecord): Promise<void> {
  const res = await fetch('/api/games', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(record),
  });
  if (!res.ok) throw new Error(`Failed to record game result: ${res.status}`);
}

export async function signOut(): Promise<void> {
  const res = await fetch('/api/auth/sign-out', { method: 'POST', redirect: 'manual' });
  // opaqueredirect means the server redirected after clearing the cookie — that's success
  if (!res.ok && res.type !== 'opaqueredirect') {
    throw new Error(`Sign out failed: ${res.status}`);
  }
}

export async function fetchAnonymousGamesCount(): Promise<number> {
  const res = await fetch('/api/stats/anonymous-games');
  if (!res.ok) throw new Error(`Failed to fetch anonymous games count: ${res.status}`);
  const data = (await res.json()) as { count: unknown };
  return typeof data?.count === 'number' ? data.count : 0;
}

export async function incrementAnonymousGamesCount(): Promise<void> {
  await fetch('/api/stats/anonymous-games', { method: 'POST' }).catch(() => {});
}

export interface LeaderboardRow {
  rank: number;
  userId: string;
  displayName: string;
  totalWins: number;
  totalLosses: number;
  bestDifficulty: 'thrall' | 'karl' | 'jarl' | null;
  bestTimeSec: number | null;
}

export interface StatsBucket {
  wins: number;
  losses: number;
  attackerWins: number;
  attackerLosses: number;
  defenderWins: number;
  defenderLosses: number;
}

export interface ProfileData {
  userId: string;
  displayName: string;
  email: string;
  isPublic: boolean;
  isAdmin: boolean;
  rank: number | null;
  bestTimeSec: number | null;
  bestDifficulty: 'thrall' | 'karl' | 'jarl' | null;
  stats: {
    total: StatsBucket;
    thrall: StatsBucket;
    karl: StatsBucket;
    jarl: StatsBucket;
  };
}

export interface GameEntry {
  id: string;
  won: boolean;
  playerSide: string;
  difficulty: string;
  durationSeconds: number;
  moveCount: number;
  playedAt: string;
}

export async function fetchLeaderboard(): Promise<LeaderboardRow[]> {
  const res = await fetch('/api/leaderboard');
  if (!res.ok) throw new Error(`Failed to fetch leaderboard: ${res.status}`);
  const data = (await res.json()) as { rows: LeaderboardRow[] };
  return data.rows;
}

export async function fetchMyProfile(): Promise<ProfileData> {
  const res = await fetch('/api/profile/me');
  if (!res.ok) throw new Error(`Failed to fetch profile: ${res.status}`);
  return res.json() as Promise<ProfileData>;
}

export async function fetchMyRecentGames(): Promise<GameEntry[]> {
  const res = await fetch('/api/profile/me/recent-games');
  if (!res.ok) throw new Error(`Failed to fetch recent games: ${res.status}`);
  const data = (await res.json()) as { games: GameEntry[] };
  return data.games;
}

export async function patchMyProfile(
  patch: { displayName?: string; isPublic?: boolean },
): Promise<ProfileData | { error: string }> {
  const res = await fetch('/api/profile/me', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  if (res.status === 409) return { error: 'display_name_taken' };
  if (res.status === 400) {
    const data = (await res.json()) as { error: string };
    return { error: data.error };
  }
  if (!res.ok) return { error: 'server_error' };
  return res.json() as Promise<ProfileData>;
}

export async function requestMagicLink(email: string): Promise<{ ok: true } | { error: string }> {
  const res = await fetch('/api/auth/request-link', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email }),
  });
  if (res.status === 429) return { error: 'rate_limit_exceeded' };
  if (!res.ok) return { error: 'server_error' };
  return { ok: true };
}

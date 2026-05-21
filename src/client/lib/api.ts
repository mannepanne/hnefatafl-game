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

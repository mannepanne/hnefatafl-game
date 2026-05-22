// ABOUT: Profile page — seven sections: identity, mastery, win rate, recent games, privacy, admin, sign out.
// ABOUT: Data fetched via React Query hooks; PATCH propagates display name change to App.

import { useState, useEffect } from 'react';
import { Shield, LogOut } from 'lucide-react';
import { Button } from '@/client/components/ui/button';
import { Input } from '@/client/components/ui/input';
import { Switch } from '@/client/components/ui/switch';
import { ScrollArea } from '@/client/components/ui/scroll-area';
import { useMyProfile, useMyRecentGames, usePatchProfile } from '@/client/hooks/useLeaderboard';
import { signOut } from '@/client/lib/api';
import { cn } from '@/client/lib/utils';
import type { StatsBucket } from '@/client/lib/api';

interface ProfilePageProps {
  onBack: () => void;
  onShowAdmin: () => void;
  onSignedOut: () => void;
  onDisplayNameChanged: (name: string) => void;
}

type DifficultyKey = 'thrall' | 'karl' | 'jarl';
type StatFilter = 'total' | DifficultyKey;
type SideFilter = 'both' | 'attackers' | 'defenders';

const DIFFICULTY_META: Record<DifficultyKey, { label: string; sub: string; icon: string }> = {
  thrall: { label: 'Thrall', sub: 'easy', icon: '🛡️' },
  karl:   { label: 'Karl',   sub: 'medium', icon: '⚔️' },
  jarl:   { label: 'Jarl',   sub: 'hard',   icon: '👑' },
};

function formatTime(seconds: number | null): string {
  if (seconds === null) return '—';
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return 'just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour}h ago`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function hasAnyGames(stats: { total: StatsBucket }): boolean {
  const t = stats.total;
  return t.wins + t.losses > 0;
}

function getBucketForFilters(
  stats: ReturnType<typeof useMyProfile>['data'] extends undefined ? never : NonNullable<ReturnType<typeof useMyProfile>['data']>['stats'],
  statFilter: StatFilter,
  sideFilter: SideFilter,
): { wins: number; losses: number } {
  const base = stats[statFilter];
  const wins =
    sideFilter === 'attackers' ? base.attackerWins
    : sideFilter === 'defenders' ? base.defenderWins
    : base.wins;
  const losses =
    sideFilter === 'attackers' ? base.attackerLosses
    : sideFilter === 'defenders' ? base.defenderLosses
    : base.losses;
  return { wins, losses };
}

export default function ProfilePage({ onBack, onShowAdmin, onSignedOut, onDisplayNameChanged }: ProfilePageProps) {
  const { data: profile, isLoading } = useMyProfile();
  const { data: recentGames } = useMyRecentGames();
  const patchProfile = usePatchProfile((updated) => {
    onDisplayNameChanged(updated.displayName);
  });

  const [displayName, setDisplayName] = useState('');
  const [isPublic, setIsPublic] = useState(false);
  const [hasChanges, setHasChanges] = useState(false);
  const [statFilter, setStatFilter] = useState<StatFilter>('total');
  const [sideFilter, setSideFilter] = useState<SideFilter>('both');
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.displayName);
      setIsPublic(profile.isPublic);
      setHasChanges(false);
    }
  }, [profile]);

  const handleSave = () => {
    setSaveError(null);
    patchProfile.mutate(
      { displayName: displayName.trim(), isPublic },
      {
        onSuccess: (result) => {
          if ('error' in result) {
            if (result.error === 'display_name_taken') {
              setSaveError('That name is already taken. Please choose another.');
            } else if (result.error === 'invalid_display_name') {
              setSaveError('Name must be 1–30 characters (letters, digits, _ or -).');
            } else {
              setSaveError('Failed to save. Please try again.');
            }
            return;
          }
          setHasChanges(false);
        },
      },
    );
  };

  const handleSignOut = async () => {
    await signOut();
    onSignedOut();
  };

  return (
    <div className="min-h-screen bg-[#f5f0e8] flex flex-col" style={{ fontFamily: 'Cinzel, serif' }}>
      <div className="flex-none flex items-center justify-between px-4 py-3 border-b border-[#c4b8a8]">
        <button
          onClick={onBack}
          className="text-[#8b7a68] hover:text-[#3a2a1a] transition-colors text-sm tracking-wider uppercase"
        >
          &larr; Back
        </button>
        <h1 className="text-[#3a2a1a] text-sm tracking-[0.2em] uppercase font-semibold">Profile</h1>
        <div className="w-16" />
      </div>

      <ScrollArea className="flex-1">
        <div className="max-w-lg lg:max-w-5xl mx-auto px-6 py-8 space-y-6">
          {isLoading ? (
            <div className="text-center py-8 text-[#8b7a68] text-sm">Loading...</div>
          ) : (
            <>
              {/* Section 1: Signed in as */}
              <div className="bg-white/70 rounded-lg p-4 border border-[#c4b8a8]">
                <div className="flex items-center gap-3">
                  <Shield className="w-5 h-5 text-[#8b4513] flex-none" />
                  <div className="min-w-0">
                    <div className="text-[#8b7a68] text-[10px] tracking-[0.2em] uppercase">Signed in as</div>
                    <div className="text-[#3a2a1a] text-sm tracking-wider truncate">{profile?.email}</div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Left column: stats */}
                <div className="space-y-6">

                  {/* Section 2: Mastery bars — only shown when user has played games */}
                  {profile && hasAnyGames(profile.stats) && (
                    <div className="bg-white/70 rounded-lg p-6 border border-[#c4b8a8]">
                      <h3 className="text-[#8b7a68] text-[10px] tracking-[0.2em] uppercase mb-4">Mastery</h3>
                      <div className="flex gap-4 mb-5 text-[10px] text-[#8b7a68] tracking-wide">
                        <div className="flex items-center gap-1.5">
                          <div className="w-3 h-2 bg-[#8b4513] rounded-sm" />
                          <span>⚔️ Attacker</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <div className="w-3 h-2 bg-[#d88550] rounded-sm" />
                          <span>🛡️ Defender</span>
                        </div>
                      </div>
                      <div className="space-y-5">
                        {(['thrall', 'karl', 'jarl'] as const).map((key) => {
                          const meta = DIFFICULTY_META[key];
                          const bucket = profile.stats[key];
                          const total = bucket.wins + bucket.losses;
                          const pct = total > 0 ? Math.round((bucket.wins / total) * 100) : 0;
                          const attackerPct = total > 0 ? (bucket.attackerWins / total) * 100 : 0;
                          const defenderPct = total > 0 ? (bucket.defenderWins / total) * 100 : 0;
                          return (
                            <div key={key}>
                              <div className="flex items-center justify-between mb-2">
                                <div className="flex items-center gap-2">
                                  <span className="text-base">{meta.icon}</span>
                                  <span className="text-[#3a2a1a] text-sm tracking-wide">{meta.label}</span>
                                  <span className="text-[#8b7a68] text-[10px]" style={{ fontFamily: 'Cormorant Garamond, serif' }}>
                                    {meta.sub}
                                  </span>
                                </div>
                                <div className="tabular-nums text-xs">
                                  <span className="text-[#8b4513] font-bold">{bucket.wins}W</span>
                                  <span className="text-[#8b7a68] mx-1">·</span>
                                  <span className="text-[#8b7a68]">{bucket.losses}L</span>
                                </div>
                              </div>
                              <div className="h-2.5 bg-[#ebe4d6] rounded-full overflow-hidden border border-[#c4b8a8]/30 flex">
                                <div className="h-full bg-[#8b4513] transition-all duration-500" style={{ width: `${attackerPct}%` }} />
                                <div className="h-full bg-[#d88550] transition-all duration-500" style={{ width: `${defenderPct}%` }} />
                              </div>
                              <div className="text-right text-[#8b7a68] text-[10px] mt-1 tabular-nums tracking-widest">
                                {total > 0 ? `${pct}%` : '—'}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                      <div className="mt-6 pt-4 border-t border-[#c4b8a8]/40 grid grid-cols-2 gap-4">
                        <div>
                          <div className="text-[#8b7a68] text-[10px] tracking-[0.15em] uppercase mb-1">Best Time</div>
                          <div className="text-[#5c4a38] text-base tabular-nums">{formatTime(profile.bestTimeSec)}</div>
                        </div>
                        <div className="text-right">
                          <div className="text-[#8b7a68] text-[10px] tracking-[0.15em] uppercase mb-1">Highest Won</div>
                          <div className="text-[#8b4513] text-base">
                            {profile.bestDifficulty && DIFFICULTY_META[profile.bestDifficulty]
                              ? `${DIFFICULTY_META[profile.bestDifficulty].icon} ${DIFFICULTY_META[profile.bestDifficulty].label}`
                              : '—'}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Section 3: Win Rate donut — only shown when user has played games */}
                  {profile && hasAnyGames(profile.stats) && (() => {
                    const { wins, losses } = getBucketForFilters(profile.stats, statFilter, sideFilter);
                    const total = wins + losses;
                    const pct = total > 0 ? Math.round((wins / total) * 100) : 0;
                    const circumference = 2 * Math.PI * 66;
                    const dash = (pct / 100) * circumference;
                    const filterOptions: { key: StatFilter; label: string }[] = [
                      { key: 'total', label: 'All' },
                      { key: 'thrall', label: 'Thrall' },
                      { key: 'karl', label: 'Karl' },
                      { key: 'jarl', label: 'Jarl' },
                    ];
                    const sideOptions: { key: SideFilter; label: string }[] = [
                      { key: 'both', label: 'Both' },
                      { key: 'attackers', label: '⚔️ Attacking' },
                      { key: 'defenders', label: '🛡️ Defending' },
                    ];
                    return (
                      <div className="bg-white/70 rounded-lg p-6 border border-[#c4b8a8]">
                        <h3 className="text-[#8b7a68] text-[10px] tracking-[0.2em] uppercase mb-5">Win Rate</h3>
                        <div className="flex gap-1 bg-[#ebe4d6]/60 rounded-full p-1 border border-[#c4b8a8]/40 mb-2">
                          {filterOptions.map((opt) => (
                            <button
                              key={opt.key}
                              onClick={() => setStatFilter(opt.key)}
                              className={cn(
                                'flex-1 text-[10px] tracking-[0.15em] uppercase px-2 py-1.5 rounded-full transition-colors',
                                statFilter === opt.key
                                  ? 'bg-[#8b4513] text-[#f5f0e8]'
                                  : 'text-[#8b7a68] hover:text-[#3a2a1a]',
                              )}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                        <div className="flex gap-1 bg-[#ebe4d6]/60 rounded-full p-1 border border-[#c4b8a8]/40 mb-6">
                          {sideOptions.map((opt) => (
                            <button
                              key={opt.key}
                              onClick={() => setSideFilter(opt.key)}
                              className={cn(
                                'flex-1 text-[10px] tracking-[0.15em] uppercase px-2 py-1.5 rounded-full transition-colors',
                                sideFilter === opt.key
                                  ? 'bg-[#8b4513] text-[#f5f0e8]'
                                  : 'text-[#8b7a68] hover:text-[#3a2a1a]',
                              )}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                        <div className="relative flex items-center justify-center">
                          <svg width="170" height="170" viewBox="0 0 170 170">
                            <circle cx="85" cy="85" r="66" fill="none" stroke="#ebe4d6" strokeWidth="18" />
                            <circle
                              cx="85" cy="85" r="66" fill="none"
                              stroke="#8b4513" strokeWidth="18"
                              strokeDasharray={`${dash} ${circumference}`}
                              transform="rotate(-90 85 85)"
                              strokeLinecap="round"
                              className="transition-all duration-500"
                            />
                          </svg>
                          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                            <div className="text-[#3a2a1a] text-4xl font-bold tabular-nums">
                              {total > 0 ? `${pct}%` : '—'}
                            </div>
                            <div className="text-[#8b7a68] text-[9px] tracking-[0.2em] uppercase mt-1">Win Rate</div>
                            <div className="text-[#8b7a68] text-xs mt-1" style={{ fontFamily: 'Cormorant Garamond, serif' }}>
                              {total > 0 ? `${wins} of ${total} games` : 'No games yet'}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                </div>
                {/* End left column */}

                {/* Right column */}
                <div className="space-y-6">

                  {/* Section 4: Recent Games */}
                  <div className="bg-white/70 rounded-lg p-6 border border-[#c4b8a8]">
                    <h3 className="text-[#8b7a68] text-[10px] tracking-[0.2em] uppercase mb-5">Recent Games</h3>
                    {!recentGames || recentGames.length === 0 ? (
                      <div className="text-[#8b7a68] text-sm text-center py-6" style={{ fontFamily: 'Cormorant Garamond, serif' }}>
                        No games yet. Play one to see it here.
                      </div>
                    ) : (
                      <div className="divide-y divide-[#c4b8a8]/30">
                        {recentGames.map((game) => {
                          const diff = game.difficulty as DifficultyKey;
                          const meta = DIFFICULTY_META[diff] ?? { icon: '', label: game.difficulty };
                          return (
                            <div key={game.id} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
                              <div className={cn(
                                'w-9 h-9 rounded-full flex items-center justify-center text-sm font-bold flex-none border',
                                game.won
                                  ? 'bg-[#8b4513] text-[#f5f0e8] border-[#8b4513]'
                                  : 'bg-[#ebe4d6] text-[#8b7a68] border-[#c4b8a8]/50',
                              )}>
                                {game.won ? 'W' : 'L'}
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5 text-[#3a2a1a] text-sm">
                                  <span className="text-base leading-none">{meta.icon}</span>
                                  <span className="tracking-wide">{meta.label}</span>
                                </div>
                                <div className="text-[#8b7a68] text-[10px] tracking-[0.15em] uppercase">
                                  as {game.playerSide}
                                </div>
                              </div>
                              <div className="text-right flex-none">
                                <div className="text-[#5c4a38] text-xs tabular-nums">{formatTime(game.durationSeconds)}</div>
                                <div className="text-[#8b7a68] text-[10px]" style={{ fontFamily: 'Cormorant Garamond, serif' }}>
                                  {formatRelativeTime(game.playedAt)}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Section 5: Identity editor */}
                  <div className="bg-white/70 rounded-lg p-6 border border-[#c4b8a8] space-y-4">
                    <div>
                      <label className="text-[#8b7a68] text-[10px] tracking-[0.2em] uppercase block mb-1.5">
                        Display Name
                      </label>
                      <Input
                        type="text"
                        value={displayName}
                        onChange={(e) => { setDisplayName(e.target.value); setHasChanges(true); }}
                        className="bg-[#f5f0e8] border-[#c4b8a8] text-[#3a2a1a] placeholder:text-[#8b7a68]/50"
                        style={{ fontFamily: 'Cormorant Garamond, serif' }}
                        maxLength={30}
                      />
                    </div>
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="text-[#5c4a38] text-sm">Show on public leaderboard</div>
                        <p className="text-[#8b7a68] text-xs" style={{ fontFamily: 'Cormorant Garamond, serif' }}>
                          Your name and stats will be visible to all visitors
                        </p>
                      </div>
                      <Switch
                        checked={isPublic}
                        onCheckedChange={(v) => { setIsPublic(v); setHasChanges(true); }}
                      />
                    </div>
                    {isPublic && hasChanges && (
                      <p className="text-[#5c4a38] text-xs" style={{ fontFamily: 'Cormorant Garamond, serif' }}>
                        This display name will be visible to everyone — looks good?
                      </p>
                    )}
                    {saveError && (
                      <p className="text-red-700 text-xs">{saveError}</p>
                    )}
                    <Button
                      onClick={handleSave}
                      disabled={!hasChanges || !displayName.trim() || patchProfile.isPending}
                      className="w-full bg-[#8b4513] hover:bg-[#a0522d] text-[#f5f0e8] font-bold tracking-wider disabled:opacity-50"
                    >
                      {patchProfile.isPending ? 'Saving...' : 'Save Changes'}
                    </Button>
                  </div>

                </div>
                {/* End right column */}
              </div>

              {/* Section 6: Privacy notice */}
              <div className="bg-[#ebe4d6]/60 rounded-lg p-4 border border-[#c4b8a8]/60">
                <h4 className="text-[#8b7a68] text-[10px] tracking-[0.2em] uppercase mb-2">Privacy</h4>
                <p className="text-[#6b5d4f] text-sm leading-relaxed" style={{ fontFamily: 'Cormorant Garamond, serif' }}>
                  We only store your email (for authentication), display name, and game statistics.
                  Your leaderboard participation is entirely opt-in — toggle it off anytime to hide your profile from other visitors.{' '}
                  <a
                    href="/privacy"
                    className="text-[#8b4513] underline underline-offset-2 hover:text-[#a0522d]"
                  >
                    Read our full privacy policy
                  </a>
                </p>
              </div>

              {/* Section 7a: Admin Panel stub — only when isAdmin */}
              {profile?.isAdmin && (
                <div className="bg-[#8b4513]/5 rounded-lg p-4 border border-[#8b4513]/20">
                  <Button
                    onClick={onShowAdmin}
                    className="w-full bg-[#3a2a1a] hover:bg-[#5c4a38] text-[#f5f0e8] font-bold tracking-wider"
                  >
                    Admin Panel
                  </Button>
                  <p className="text-[#8b7a68] text-xs text-center mt-2" style={{ fontFamily: 'Cormorant Garamond, serif' }}>
                    Manage users, export data, and administer the site.
                  </p>
                </div>
              )}

              {/* Section 7b: Sign Out */}
              <div className="pt-2">
                <button
                  onClick={handleSignOut}
                  className="w-full flex items-center justify-center gap-2 text-[#8b7a68] hover:text-[#3a2a1a] transition-colors text-sm tracking-wider"
                >
                  <LogOut className="w-4 h-4" />
                  Sign Out
                </button>
              </div>
            </>
          )}
        </div>
      </ScrollArea>
    </div>
  );
}

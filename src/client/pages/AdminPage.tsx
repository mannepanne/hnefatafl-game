// ABOUT: Admin panel — user management for administrators (is_admin = 1 only).
// ABOUT: Stats summary, searchable user list with ban/unban, export, rename, delete, visibility toggle.

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Search, Download, Trash2, Edit2, Eye, EyeOff, X, Check, Shield, ShieldOff } from 'lucide-react';
import { ScrollArea } from '@/client/components/ui/scroll-area';
import { Input } from '@/client/components/ui/input';
import { Button } from '@/client/components/ui/button';
import type { CurrentUser, AdminUser, AdminStats } from '@/client/lib/api';
import { fetchAdminStats, fetchAdminUsers, exportAdminUser, patchAdminUser, deleteAdminUser, ApiError } from '@/client/lib/api';

interface AdminPageProps {
  onBack: () => void;
  currentUser: CurrentUser | null;
}

function StatCard({ label, value }: { label: string; value: number }) {
  return (
    <div className="bg-white/70 rounded-lg border border-[#c4b8a8] px-4 py-3 text-center">
      <div className="text-2xl font-semibold text-[#3a2a1a]" style={{ fontFamily: 'Cormorant Garamond, serif' }}>
        {value}
      </div>
      <div className="text-[#8b7a68] text-xs tracking-wider uppercase mt-0.5">{label}</div>
    </div>
  );
}

function UserRow({
  user,
  currentUserId,
  onRefresh,
}: {
  user: AdminUser;
  currentUserId: string;
  onRefresh: () => void;
}) {
  const [editingName, setEditingName] = useState(false);
  const [newName, setNewName] = useState(user.displayName);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);

  const isSelf = user.userId === currentUserId;

  async function withBusy(fn: () => Promise<void>) {
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  }

  const handleExport = () =>
    withBusy(async () => {
      await exportAdminUser(user.userId);
    });

  const handleSaveName = () =>
    withBusy(async () => {
      const trimmed = newName.trim();
      if (!trimmed) return;
      await patchAdminUser(user.userId, { displayName: trimmed });
      setEditingName(false);
      onRefresh();
    });

  const handleToggleVisibility = () =>
    withBusy(async () => {
      await patchAdminUser(user.userId, { isPublic: !user.isPublic });
      onRefresh();
    });

  const handleToggleBan = () =>
    withBusy(async () => {
      await patchAdminUser(user.userId, { isBanned: !user.isBanned });
      onRefresh();
    });

  const handleDelete = () =>
    withBusy(async () => {
      await deleteAdminUser(user.userId);
      setConfirmDelete(false);
      onRefresh();
    });

  return (
    <div className="bg-white/70 rounded-lg border border-[#c4b8a8] p-4 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          {editingName ? (
            <div className="flex items-center gap-2">
              <Input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className="bg-[#f5f0e8] border-[#c4b8a8] text-[#3a2a1a] text-sm h-8"
                style={{ fontFamily: 'Cormorant Garamond, serif' }}
                maxLength={32}
                autoFocus
                onKeyDown={(e) => { if (e.key === 'Enter') void handleSaveName(); }}
              />
              <button onClick={() => void handleSaveName()} className="text-green-700 hover:text-green-900" disabled={busy}>
                <Check className="w-4 h-4" />
              </button>
              <button
                onClick={() => { setEditingName(false); setNewName(user.displayName); }}
                className="text-[#8b7a68] hover:text-[#3a2a1a]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[#3a2a1a] text-sm tracking-wider font-semibold truncate">
                {user.displayName}
              </span>
              {user.isAdmin && (
                <span className="text-[10px] tracking-wider uppercase text-[#8b4513] bg-[#8b4513]/10 px-1.5 py-0.5 rounded">
                  Admin
                </span>
              )}
              {user.isBanned && (
                <span className="text-[10px] tracking-wider uppercase text-red-700 bg-red-100 px-1.5 py-0.5 rounded">
                  Banned
                </span>
              )}
              {isSelf && (
                <span className="text-[10px] tracking-wider uppercase text-[#5a7a68] bg-[#5a7a68]/10 px-1.5 py-0.5 rounded">
                  You
                </span>
              )}
            </div>
          )}
          <div className="text-[#8b7a68] text-xs mt-0.5 truncate" style={{ fontFamily: 'Cormorant Garamond, serif' }}>
            {user.email}
          </div>
        </div>
      </div>

      <div className="flex gap-4 text-xs text-[#6b5d4f]" style={{ fontFamily: 'Cormorant Garamond, serif' }}>
        <span>{user.gameCount} games</span>
        <span>
          Joined{' '}
          {new Date(user.createdAt).toLocaleDateString('en-GB', {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
          })}
        </span>
        <span className={user.isPublic ? 'text-green-700' : 'text-[#8b7a68]'}>
          {user.isPublic ? 'Public' : 'Private'}
        </span>
      </div>

      {confirmDelete ? (
        <div className="flex items-center gap-3 bg-red-50 rounded p-3 border border-red-200">
          <p className="text-red-800 text-xs flex-1" style={{ fontFamily: 'Cormorant Garamond, serif' }}>
            This will permanently delete this user&apos;s account and all game history. This cannot be undone.
          </p>
          <Button
            onClick={() => void handleDelete()}
            disabled={busy}
            className="bg-red-600 hover:bg-red-700 text-white text-xs px-3 h-7"
            size="sm"
          >
            Confirm
          </Button>
          <button onClick={() => setConfirmDelete(false)} className="text-[#8b7a68] hover:text-[#3a2a1a]">
            <X className="w-4 h-4" />
          </button>
        </div>
      ) : (
        <div className="flex gap-3 flex-wrap">
          <button
            onClick={() => void handleExport()}
            disabled={busy}
            className="flex items-center gap-1.5 text-[#8b7a68] hover:text-[#3a2a1a] text-xs transition-colors disabled:opacity-50"
            title="Export user data"
          >
            <Download className="w-3.5 h-3.5" />
            Export
          </button>
          {!isSelf && (
            <>
              <button
                onClick={() => setEditingName(true)}
                disabled={busy}
                className="flex items-center gap-1.5 text-[#8b7a68] hover:text-[#3a2a1a] text-xs transition-colors disabled:opacity-50"
                title="Edit display name"
              >
                <Edit2 className="w-3.5 h-3.5" />
                Rename
              </button>
              <button
                onClick={() => void handleToggleVisibility()}
                disabled={busy}
                className="flex items-center gap-1.5 text-[#8b7a68] hover:text-[#3a2a1a] text-xs transition-colors disabled:opacity-50"
                title={user.isPublic ? 'Hide from leaderboard' : 'Show on leaderboard'}
              >
                {user.isPublic ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                {user.isPublic ? 'Hide' : 'Show'}
              </button>
              {!user.isAdmin && (
                <>
                  <button
                    onClick={() => void handleToggleBan()}
                    disabled={busy}
                    className={`flex items-center gap-1.5 text-xs transition-colors disabled:opacity-50 ${
                      user.isBanned
                        ? 'text-green-700 hover:text-green-900'
                        : 'text-orange-600 hover:text-orange-800'
                    }`}
                    title={user.isBanned ? 'Unban user' : 'Ban user'}
                  >
                    {user.isBanned ? <ShieldOff className="w-3.5 h-3.5" /> : <Shield className="w-3.5 h-3.5" />}
                    {user.isBanned ? 'Unban' : 'Ban'}
                  </button>
                  <button
                    onClick={() => setConfirmDelete(true)}
                    disabled={busy}
                    className="flex items-center gap-1.5 text-red-500 hover:text-red-700 text-xs transition-colors disabled:opacity-50"
                    title="Delete user"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete
                  </button>
                </>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

export default function AdminPage({ onBack, currentUser }: AdminPageProps) {
  const queryClient = useQueryClient();
  const [searchQuery, setSearchQuery] = useState('');

  const { data: stats } = useQuery<AdminStats>({
    queryKey: ['admin-stats'],
    queryFn: fetchAdminStats,
  });

  const {
    data: users,
    isLoading,
    error,
  } = useQuery<AdminUser[]>({
    queryKey: ['admin-users'],
    queryFn: () => fetchAdminUsers(),
    retry: (_, err) => !(err instanceof ApiError && err.status === 403),
  });

  const handleRefresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['admin-users'] });
    void queryClient.invalidateQueries({ queryKey: ['admin-stats'] });
  };

  // Access denied for non-admins (403 from API) or unauthenticated
  const isForbidden = error instanceof ApiError && error.status === 403;
  if (!currentUser || isForbidden) {
    return (
      <div className="min-h-screen bg-[#f5f0e8] flex flex-col" style={{ fontFamily: 'Cinzel, serif' }}>
        <div className="flex-none flex items-center justify-between px-4 py-3 border-b border-[#c4b8a8]">
          <button onClick={onBack} className="text-[#8b7a68] hover:text-[#3a2a1a] transition-colors text-sm tracking-wider uppercase">
            &larr; Back
          </button>
          <h1 className="text-[#3a2a1a] text-sm tracking-[0.2em] uppercase font-semibold">Admin</h1>
          <div className="w-16" />
        </div>
        <div className="flex-1 flex items-center justify-center px-4">
          <p className="text-[#8b7a68] text-sm">Access denied.</p>
        </div>
      </div>
    );
  }

  const filteredUsers = users?.filter((u) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return u.email.toLowerCase().includes(q) || u.displayName.toLowerCase().includes(q);
  });

  return (
    <div className="min-h-screen bg-[#f5f0e8] flex flex-col" style={{ fontFamily: 'Cinzel, serif' }}>
      <div className="flex-none flex items-center justify-between px-4 py-3 border-b border-[#c4b8a8]">
        <button onClick={onBack} className="text-[#8b7a68] hover:text-[#3a2a1a] transition-colors text-sm tracking-wider uppercase">
          &larr; Back
        </button>
        <h1 className="text-[#3a2a1a] text-sm tracking-[0.2em] uppercase font-semibold">Admin Panel</h1>
        <div className="w-16" />
      </div>

      <ScrollArea className="flex-1">
        <div className="max-w-2xl mx-auto px-6 py-8 space-y-6">
          {/* Stats summary */}
          {stats && (
            <div className="grid grid-cols-3 gap-3">
              <StatCard label="Users" value={stats.totalUsers} />
              <StatCard label="Games played" value={stats.totalGames} />
              <StatCard label="New this month" value={stats.recentSignups} />
            </div>
          )}

          {/* Search bar */}
          <div className="flex items-center gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#8b7a68]" />
              <Input
                placeholder="Search by name or email…"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 bg-white/70 border-[#c4b8a8] text-[#3a2a1a] placeholder:text-[#8b7a68]/50"
                style={{ fontFamily: 'Cormorant Garamond, serif' }}
              />
            </div>
            <span className="text-[#8b7a68] text-xs tracking-wider whitespace-nowrap">
              {filteredUsers?.length ?? 0} users
            </span>
          </div>

          {/* User list */}
          {isLoading ? (
            <div className="text-center py-8 text-[#8b7a68] text-sm">Loading users…</div>
          ) : error ? (
            <div className="text-center py-8 text-red-600 text-sm">Failed to load users.</div>
          ) : filteredUsers && filteredUsers.length > 0 ? (
            <div className="space-y-3">
              {filteredUsers.map((u) => (
                <UserRow key={u.userId} user={u} currentUserId={currentUser.userId} onRefresh={handleRefresh} />
              ))}
            </div>
          ) : (
            <div className="text-center py-8 text-[#8b7a68] text-sm">
              {searchQuery ? 'No users match your search.' : 'No users found.'}
            </div>
          )}
        </div>
      </ScrollArea>
    </div>
  );
}

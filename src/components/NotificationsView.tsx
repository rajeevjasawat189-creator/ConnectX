import { Bell, CheckCheck, Eye, Heart, MessageCircle, Radio, Sparkles, UserPlus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api, timeAgo } from '../lib/api';
import type { NotificationItem } from '../types';
import { Avatar } from './Avatar';

interface NotificationsViewProps {
  onOpenUser: (userId: string) => void;
  onMarkAllRead: () => void;
  onToast: (msg: string) => void;
  refreshTick: number;
}

const FILTERS = [
  ['all', 'All'],
  ['profile_view', 'Profile Views'],
  ['like', 'Likes'],
  ['comment', 'Comments'],
  ['follow', 'Follows'],
  ['message', 'Messages'],
  ['snap', 'Snaps'],
] as const;

export function NotificationsView({
  onOpenUser,
  onMarkAllRead,
  onToast,
  refreshTick,
}: NotificationsViewProps) {
  const [filter, setFilter] = useState<string>('all');
  const [items, setItems] = useState<NotificationItem[]>([]);

  async function load() {
    try {
      const res = await api<{ notifications: NotificationItem[] }>(
        `/api/notifications?type=${filter}`,
      );
      setItems(res.notifications);
    } catch {
      onToast('Could not load notifications');
    }
  }

  useEffect(() => {
    load();
  }, [filter, refreshTick]);

  async function markAll() {
    try {
      await api('/api/notifications/read-all', { method: 'POST' });
      setItems((prev) => prev.map((n) => ({ ...n, read: true })));
      onMarkAllRead();
      onToast('All notifications marked read');
    } catch {
      onToast('Failed to mark read');
    }
  }

  function renderIcon(type: NotificationItem['type']) {
    if (type === 'profile_view') return <Eye className="w-4 h-4 text-blue-500" />;
    if (type === 'like') return <Heart className="w-4 h-4 text-rose-500" />;
    if (type === 'comment' || type === 'message') return <MessageCircle className="w-4 h-4 text-sky-500" />;
    if (type === 'follow') return <UserPlus className="w-4 h-4 text-emerald-500" />;
    if (type === 'live') return <Radio className="w-4 h-4 text-rose-500" />;
    if (type === 'snap' || type === 'story_reaction') return <Sparkles className="w-4 h-4 text-amber-500" />;
    return <Bell className="w-4 h-4 text-slate-400" />;
  }

  return (
    <div className="space-y-5 pb-8">
      <div className="flex items-center justify-between gap-4">
        <h2 className="font-display text-xl font-bold tracking-tight">Notifications</h2>
        <button
          type="button"
          onClick={markAll}
          className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
        >
          <CheckCheck className="w-3.5 h-3.5" />
          Mark all read
        </button>
      </div>

      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
        {FILTERS.map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setFilter(key)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap cursor-pointer ${
              filter === key
                ? 'bg-blue-600 text-white'
                : 'bg-white dark:bg-[#11151E] border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11151E] divide-y divide-slate-100 dark:divide-slate-800/70 overflow-hidden">
        {items.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-500">No notifications in this category.</div>
        ) : (
          items.map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => n.actor?.id && onOpenUser(n.actor.id)}
              className={`w-full px-4 py-3.5 flex items-center gap-3 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer ${
                !n.read ? 'bg-blue-500/5' : ''
              }`}
            >
              <Avatar user={n.actor} size="sm" />
              <div className="flex-1 min-w-0">
                <p className="text-sm text-slate-800 dark:text-slate-200">{n.text}</p>
                <span className="text-xs text-slate-400">{timeAgo(n.createdAt)}</span>
              </div>
              <div className="shrink-0">{renderIcon(n.type)}</div>
            </button>
          ))
        )}
      </div>
    </div>
  );
}

import { Film, Hash, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api, formatCompact } from '../lib/api';
import type { PostItem, PublicUser, ReelItem } from '../types';
import { Avatar, VerifiedBadge } from './Avatar';

interface ExploreViewProps {
  initialQuery?: string;
  onOpenUser: (userId: string) => void;
  onViewProfilePicture: (user: PublicUser) => void;
  onOpenReels: () => void;
  onToast: (msg: string) => void;
}

export function ExploreView({
  initialQuery = '',
  onOpenUser,
  onViewProfilePicture,
  onOpenReels,
  onToast,
}: ExploreViewProps) {
  const [query, setQuery] = useState(initialQuery);
  const [hashtags, setHashtags] = useState<{ tag: string; count: number }[]>([]);
  const [users, setUsers] = useState<PublicUser[]>([]);
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [reels, setReels] = useState<ReelItem[]>([]);

  async function runSearch(q: string) {
    try {
      const res = await api<{
        trendingHashtags: { tag: string; count: number }[];
        suggestedUsers: PublicUser[];
        posts: PostItem[];
        reels: ReelItem[];
      }>(`/api/explore?q=${encodeURIComponent(q)}`);
      setHashtags(res.trendingHashtags);
      setUsers(res.suggestedUsers);
      setPosts(res.posts);
      setReels(res.reels);
    } catch {
      onToast('Search failed');
    }
  }

  useEffect(() => {
    setQuery(initialQuery);
    runSearch(initialQuery);
  }, [initialQuery]);

  async function toggleFollow(userId: string) {
    try {
      const res = await api<{ isFollowing: boolean }>(`/api/users/${userId}/follow`, { method: 'POST' });
      setUsers((prev) =>
        prev.map((u) => (u.id === userId ? { ...u, isFollowing: res.isFollowing } : u)),
      );
    } catch {
      onToast('Could not follow user');
    }
  }

  return (
    <div className="space-y-6 pb-8">
      {/* Search Bar */}
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            runSearch(e.target.value);
          }}
          placeholder="Search people, #hashtags, or posts..."
          className="w-full h-12 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11151E] pl-11 pr-4 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
      </div>

      {/* Trending Hashtags */}
      <section className="space-y-3">
        <h3 className="font-display font-semibold text-sm flex items-center gap-1.5">
          <Hash className="w-4 h-4 text-blue-500" />
          Trending Hashtags
        </h3>
        <div className="flex flex-wrap gap-2">
          {hashtags.map((h) => (
            <button
              key={h.tag}
              type="button"
              onClick={() => {
                setQuery(h.tag);
                runSearch(h.tag);
              }}
              className="px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11151E] hover:border-blue-500 text-xs font-medium transition-colors cursor-pointer"
            >
              #{h.tag} <span className="text-slate-400 tabular-nums ml-1">{h.count}</span>
            </button>
          ))}
        </div>
      </section>

      {/* Suggested Accounts */}
      <section className="space-y-3">
        <h3 className="font-display font-semibold text-sm">Suggested Accounts</h3>
        <div className="grid sm:grid-cols-2 gap-3">
          {users.map((u) => (
            <div
              key={u.id}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11151E] p-3.5 flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <Avatar user={u} size="md" showOnline onClick={() => onViewProfilePicture(u)} />
                <button
                  type="button"
                  onClick={() => onOpenUser(u.id)}
                  className="text-left min-w-0 cursor-pointer"
                >
                  <div className="flex items-center gap-1 text-sm font-semibold truncate">
                    <span className="truncate">{u.displayName}</span>
                    {u.isVerified && <VerifiedBadge className="w-3.5 h-3.5" />}
                  </div>
                  <div className="text-xs text-slate-500 truncate">
                    @{u.username} · {u.followersCount} followers
                  </div>
                </button>
              </div>
              <button
                type="button"
                onClick={() => toggleFollow(u.id)}
                className={`h-8 px-3 rounded-lg text-xs font-semibold shrink-0 cursor-pointer ${
                  u.isFollowing
                    ? 'border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    : 'bg-blue-600 hover:bg-blue-700 text-white'
                }`}
              >
                {u.isFollowing ? 'Following' : 'Follow'}
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Trending Reels */}
      {reels.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display font-semibold text-sm flex items-center gap-1.5">
              <Film className="w-4 h-4 text-rose-500" />
              Trending Reels
            </h3>
            <button
              type="button"
              onClick={onOpenReels}
              className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
            >
              Watch all
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {reels.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={onOpenReels}
                className="aspect-[9/14] rounded-2xl overflow-hidden bg-slate-900 relative group cursor-pointer"
              >
                <img
                  src={r.mediaUrl}
                  alt={r.caption}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
                <div className="absolute bottom-2.5 left-2.5 right-2.5 text-left text-white">
                  <div className="text-[11px] font-semibold truncate">@{r.author?.username}</div>
                  <div className="text-[10px] text-white/80 tabular-nums">{formatCompact(r.viewsCount)} views</div>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Popular Content */}
      <section className="space-y-3">
        <h3 className="font-display font-semibold text-sm">Popular Posts</h3>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {posts.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => p.author && onOpenUser(p.author.id)}
              className="aspect-[4/3] rounded-2xl overflow-hidden bg-slate-900 relative group cursor-pointer"
            >
              {p.mediaUrl && (
                <img
                  src={p.mediaUrl}
                  alt={p.caption}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-end p-3 text-white text-xs font-medium">
                {p.likesCount} likes · @{p.author?.username}
              </div>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}

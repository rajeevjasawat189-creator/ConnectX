import { Bookmark, Eye, Heart, MessageCircle, Music, Send, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { api, FILTER_STYLES, formatCompact, timeAgo } from '../lib/api';
import type { PublicUser, ReelItem } from '../types';
import { Avatar, VerifiedBadge } from './Avatar';

interface ReelsViewProps {
  onOpenUser: (userId: string) => void;
  onViewProfilePicture: (user: PublicUser) => void;
  onToast: (msg: string) => void;
  refreshTick: number;
}

export function ReelsView({
  onOpenUser,
  onViewProfilePicture,
  onToast,
  refreshTick,
}: ReelsViewProps) {
  const [reels, setReels] = useState<ReelItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeCommentReel, setActiveCommentReel] = useState<ReelItem | null>(null);
  const [commentText, setCommentText] = useState('');

  async function loadReels() {
    setLoading(true);
    try {
      const res = await api<{ reels: ReelItem[] }>('/api/reels');
      setReels(res.reels);
      if (res.reels[0]) {
        api(`/api/reels/${res.reels[0].id}/view`, { method: 'POST' }).catch(() => {});
      }
    } catch {
      onToast('Could not load reels');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadReels();
  }, [refreshTick]);

  async function toggleLike(reel: ReelItem) {
    try {
      const res = await api<{ liked: boolean; likesCount: number }>(`/api/reels/${reel.id}/like`, {
        method: 'POST',
      });
      setReels((prev) =>
        prev.map((r) => (r.id === reel.id ? { ...r, likedByMe: res.liked, likesCount: res.likesCount } : r)),
      );
    } catch {
      onToast('Action failed');
    }
  }

  async function toggleSave(reel: ReelItem) {
    try {
      const res = await api<{ saved: boolean }>(`/api/reels/${reel.id}/save`, { method: 'POST' });
      setReels((prev) =>
        prev.map((r) => (r.id === reel.id ? { ...r, savedByMe: res.saved } : r)),
      );
      onToast(res.saved ? 'Reel saved' : 'Removed from saved reels');
    } catch {
      onToast('Action failed');
    }
  }

  async function toggleFollow(userId: string) {
    try {
      const res = await api<{ isFollowing: boolean }>(`/api/users/${userId}/follow`, { method: 'POST' });
      setReels((prev) =>
        prev.map((r) =>
          r.author?.id === userId
            ? { ...r, author: { ...r.author, isFollowing: res.isFollowing } }
            : r,
        ),
      );
    } catch {
      onToast('Could not update follow');
    }
  }

  async function addComment(e: FormEvent) {
    e.preventDefault();
    if (!activeCommentReel || !commentText.trim()) return;
    try {
      const res = await api<{ comment: ReelItem['comments'][number] }>(
        `/api/reels/${activeCommentReel.id}/comment`,
        {
          method: 'POST',
          body: JSON.stringify({ text: commentText }),
        },
      );
      const updated = {
        ...activeCommentReel,
        comments: [...activeCommentReel.comments, res.comment],
      };
      setActiveCommentReel(updated);
      setReels((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      setCommentText('');
    } catch {
      onToast('Could not post comment');
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-[70vh] text-sm text-slate-500">
        Loading vertical reels...
      </div>
    );
  }

  if (reels.length === 0) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11151E] p-12 text-center">
        <p className="font-display font-semibold">No reels yet</p>
        <p className="text-sm text-slate-500 mt-1">Share a vertical reel from the Create tab.</p>
      </div>
    );
  }

  return (
    <div className="flex justify-center">
      <div className="w-full max-w-[430px] h-[calc(100vh-140px)] min-h-[540px] overflow-y-auto snap-y-mandatory no-scrollbar space-y-5 pb-6">
        {reels.map((reel) => {
          const filterCss = FILTER_STYLES[reel.filter || 'none']?.css || 'none';
          return (
            <div
              key={reel.id}
              className="relative w-full h-full min-h-[540px] snap-start-always rounded-3xl overflow-hidden bg-slate-950 border border-slate-800 shadow-2xl flex flex-col justify-end"
            >
              {reel.mediaType === 'video' ? (
                <video
                  src={reel.mediaUrl}
                  autoPlay
                  loop
                  muted
                  playsInline
                  controls={false}
                  className="absolute inset-0 w-full h-full object-cover"
                  style={{ filter: filterCss }}
                />
              ) : (
                <img
                  src={reel.mediaUrl}
                  alt={reel.caption}
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 w-full h-full object-cover"
                  style={{ filter: filterCss }}
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/10 to-black/30 pointer-events-none" />

              {/* Top views counter */}
              <div className="absolute top-4 left-4 right-4 flex items-center justify-between text-white text-xs">
                <span className="font-display font-semibold tracking-tight text-sm">Reels</span>
                <span className="flex items-center gap-1.5 tabular-nums bg-black/40 backdrop-blur-md px-2.5 py-1 rounded-lg">
                  <Eye className="w-3.5 h-3.5" />
                  {formatCompact(reel.viewsCount)}
                </span>
              </div>

              {/* Right Action Rail */}
              <div className="absolute right-3 bottom-20 flex flex-col items-center gap-4 text-white z-10">
                <button
                  type="button"
                  onClick={() => toggleLike(reel)}
                  className="flex flex-col items-center gap-1 cursor-pointer"
                >
                  <div className={`w-11 h-11 rounded-full bg-black/40 backdrop-blur-md flex items-center justify-center ${reel.likedByMe ? 'text-rose-500' : 'text-white'}`}>
                    <Heart className={`w-5 h-5 ${reel.likedByMe ? 'fill-rose-500' : ''}`} />
                  </div>
                  <span className="text-[11px] font-semibold tabular-nums">{formatCompact(reel.likesCount)}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveCommentReel(reel)}
                  className="flex flex-col items-center gap-1 cursor-pointer"
                >
                  <div className="w-11 h-11 rounded-full bg-black/40 backdrop-blur-md flex items-center justify-center">
                    <MessageCircle className="w-5 h-5" />
                  </div>
                  <span className="text-[11px] font-semibold tabular-nums">{reel.comments.length}</span>
                </button>
                <button
                  type="button"
                  onClick={() => toggleSave(reel)}
                  className="flex flex-col items-center gap-1 cursor-pointer"
                >
                  <div className={`w-11 h-11 rounded-full bg-black/40 backdrop-blur-md flex items-center justify-center ${reel.savedByMe ? 'text-blue-400' : 'text-white'}`}>
                    <Bookmark className={`w-5 h-5 ${reel.savedByMe ? 'fill-blue-400' : ''}`} />
                  </div>
                  <span className="text-[11px] font-medium">Save</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(`${window.location.origin}/?reel=${reel.id}`).catch(() => {});
                    onToast('Reel link copied');
                  }}
                  className="flex flex-col items-center gap-1 cursor-pointer"
                >
                  <div className="w-11 h-11 rounded-full bg-black/40 backdrop-blur-md flex items-center justify-center">
                    <Send className="w-5 h-5" />
                  </div>
                  <span className="text-[11px] font-semibold tabular-nums">{formatCompact(reel.sharesCount)}</span>
                </button>
              </div>

              {/* Bottom Info */}
              <div className="relative z-10 p-4 pr-16 space-y-2.5 text-white">
                <div className="flex items-center gap-2.5">
                  <Avatar
                    user={reel.author}
                    size="sm"
                    onClick={() => reel.author && onViewProfilePicture(reel.author)}
                  />
                  <button
                    type="button"
                    onClick={() => reel.author && onOpenUser(reel.author.id)}
                    className="flex items-center gap-1 text-sm font-semibold hover:underline cursor-pointer"
                  >
                    @{reel.author?.username}
                    {reel.author?.isVerified && <VerifiedBadge className="w-3.5 h-3.5" />}
                  </button>
                  {reel.author && !reel.author.isFollowing && (
                    <button
                      type="button"
                      onClick={() => toggleFollow(reel.author!.id)}
                      className="px-2.5 py-1 rounded-lg border border-white/50 text-xs font-semibold hover:bg-white/15 cursor-pointer"
                    >
                      Follow
                    </button>
                  )}
                </div>
                <p className="text-sm text-white/95 line-clamp-2">{reel.caption}</p>
                <div className="flex items-center gap-2 text-xs text-white/80">
                  <Music className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{reel.audioTrack}</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Comments Drawer */}
      {activeCommentReel && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full sm:max-w-md bg-white dark:bg-[#11151E] rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 max-h-[75vh] flex flex-col">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <h4 className="font-display font-semibold text-sm">
                Comments ({activeCommentReel.comments.length})
              </h4>
              <button
                type="button"
                onClick={() => setActiveCommentReel(null)}
                className="w-8 h-8 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5 space-y-3">
              {activeCommentReel.comments.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-6">No comments yet.</p>
              ) : (
                activeCommentReel.comments.map((c) => (
                  <div key={c.id} className="flex items-start gap-2.5 text-sm">
                    <Avatar user={c.author} size="sm" />
                    <div>
                      <span className="font-semibold text-xs mr-1.5">{c.author?.username}</span>
                      <span className="text-xs text-slate-400">{timeAgo(c.createdAt)}</span>
                      <p className="text-sm text-slate-700 dark:text-slate-300 mt-0.5">{c.text}</p>
                    </div>
                  </div>
                ))
              )}
            </div>
            <form onSubmit={addComment} className="p-4 border-t border-slate-200 dark:border-slate-800 flex gap-2">
              <input
                type="text"
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder="Write a comment..."
                className="flex-1 h-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#090B10] px-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <button
                type="submit"
                className="px-4 h-10 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
              >
                Send
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

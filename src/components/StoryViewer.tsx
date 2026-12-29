import { ChevronLeft, ChevronRight, Eye, Send, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { api, FILTER_STYLES, timeAgo } from '../lib/api';
import type { StoryItem } from '../types';
import { Avatar, VerifiedBadge } from './Avatar';

interface StoryViewerProps {
  stories: StoryItem[];
  startIndex: number;
  currentUserId: string;
  onClose: () => void;
  onUpdated: () => void;
  onOpenUser: (userId: string) => void;
  onToast: (msg: string) => void;
}

const REACTIONS = ['❤️', '🔥', '👏', '😍', '😮'];

export function StoryViewer({
  stories,
  startIndex,
  currentUserId,
  onClose,
  onUpdated,
  onOpenUser,
  onToast,
}: StoryViewerProps) {
  const [idx, setIdx] = useState(startIndex);
  const [reply, setReply] = useState('');
  const [showViewers, setShowViewers] = useState(false);
  const [progress, setProgress] = useState(0);

  const story = stories[idx];
  const isOwner = story?.authorId === currentUserId;

  useEffect(() => {
    if (!story) return;
    setProgress(0);
    setShowViewers(false);
    api(`/api/stories/${story.id}/view`, { method: 'POST' }).catch(() => {});
  }, [story?.id]);

  useEffect(() => {
    if (!story || showViewers) return;
    const timer = window.setInterval(() => {
      setProgress((p) => {
        if (p >= 100) {
          if (idx < stories.length - 1) setIdx(idx + 1);
          else onClose();
          return 0;
        }
        return p + 2;
      });
    }, 120);
    return () => window.clearInterval(timer);
  }, [idx, stories.length, showViewers, story, onClose]);

  if (!story) return null;

  const filterCss = FILTER_STYLES[story.filter || 'none']?.css || 'none';

  async function sendReaction(emoji: string) {
    try {
      await api(`/api/stories/${story.id}/react`, {
        method: 'POST',
        body: JSON.stringify({ emoji }),
      });
      onToast(`Sent ${emoji} reaction`);
      onUpdated();
    } catch {
      onToast('Could not send reaction');
    }
  }

  async function sendReply(e: FormEvent) {
    e.preventDefault();
    if (!reply.trim()) return;
    try {
      await api(`/api/stories/${story.id}/reply`, {
        method: 'POST',
        body: JSON.stringify({ text: reply }),
      });
      setReply('');
      onToast('Reply sent');
      onUpdated();
    } catch {
      onToast('Could not send reply');
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/95 flex items-center justify-center p-0 sm:p-6">
      <button
        type="button"
        onClick={onClose}
        className="absolute top-4 right-4 z-20 w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
        aria-label="Close story"
      >
        <X className="w-5 h-5" />
      </button>

      {idx > 0 && (
        <button
          type="button"
          onClick={() => setIdx(idx - 1)}
          className="hidden sm:flex absolute left-6 z-20 w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 text-white items-center justify-center cursor-pointer"
          aria-label="Previous story"
        >
          <ChevronLeft className="w-6 h-6" />
        </button>
      )}

      {idx < stories.length - 1 && (
        <button
          type="button"
          onClick={() => setIdx(idx + 1)}
          className="hidden sm:flex absolute right-6 z-20 w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 text-white items-center justify-center cursor-pointer"
          aria-label="Next story"
        >
          <ChevronRight className="w-6 h-6" />
        </button>
      )}

      <div
        className="relative w-full h-full sm:w-[400px] sm:h-[720px] sm:max-h-[90vh] sm:rounded-3xl overflow-hidden bg-slate-900 flex flex-col justify-between"
        style={story.mediaType === 'text' ? { background: story.bgGradient } : undefined}
      >
        {story.mediaUrl && story.mediaType === 'image' && (
          <img
            src={story.mediaUrl}
            alt={story.overlayText || 'Story'}
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover"
            style={{ filter: filterCss }}
          />
        )}
        {story.mediaUrl && story.mediaType === 'video' && (
          <video
            src={story.mediaUrl}
            autoPlay
            loop
            playsInline
            muted
            className="absolute inset-0 w-full h-full object-cover"
            style={{ filter: filterCss }}
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-b from-black/70 via-transparent to-black/80 pointer-events-none" />

        {/* Progress & Header */}
        <div className="relative z-10 p-4 space-y-3">
          <div className="flex gap-1">
            {stories.map((s, i) => (
              <div key={s.id} className="h-0.5 flex-1 rounded-full bg-white/30 overflow-hidden">
                <div
                  className="h-full bg-white transition-all duration-100"
                  style={{ width: i < idx ? '100%' : i === idx ? `${progress}%` : '0%' }}
                />
              </div>
            ))}
          </div>
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => {
                onClose();
                if (story.author?.id) onOpenUser(story.author.id);
              }}
              className="flex items-center gap-2.5 text-left cursor-pointer"
            >
              <Avatar user={story.author} size="sm" />
              <div>
                <div className="flex items-center gap-1 text-sm font-semibold text-white">
                  <span>{story.author?.displayName}</span>
                  {story.author?.isVerified && <VerifiedBadge className="w-3.5 h-3.5" />}
                </div>
                <div className="text-[11px] text-white/75">
                  {timeAgo(story.createdAt)} · {story.privacy === 'followers' ? 'Followers' : 'Public'}
                </div>
              </div>
            </button>
          </div>
        </div>

        {/* Center Overlays */}
        <div className="relative z-10 px-6 text-center space-y-3 my-auto">
          {story.overlayText && (
            <p className="font-display text-2xl font-bold text-white drop-shadow-lg leading-tight">
              {story.overlayText}
            </p>
          )}
          {story.sticker && (
            <div className="inline-flex items-center px-3.5 py-1.5 rounded-xl bg-black/50 backdrop-blur-md border border-white/20 text-xs font-semibold text-white">
              {story.sticker}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="relative z-10 p-4 space-y-3">
          {isOwner ? (
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => setShowViewers((v) => !v)}
                className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-semibold cursor-pointer"
              >
                <Eye className="w-4 h-4" />
                {story.viewerIds.length} views
              </button>
              <span className="text-xs text-white/70">
                {story.reactions.length} reactions · {story.replies.length} replies
              </span>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-center gap-2">
                {REACTIONS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => sendReaction(emoji)}
                    className="w-10 h-10 rounded-full bg-white/15 hover:bg-white/30 text-lg flex items-center justify-center active:scale-90 transition-transform cursor-pointer"
                  >
                    {emoji}
                  </button>
                ))}
              </div>
              <form onSubmit={sendReply} className="flex items-center gap-2">
                <input
                  type="text"
                  value={reply}
                  onChange={(e) => setReply(e.target.value)}
                  placeholder="Reply to story..."
                  className="flex-1 h-11 rounded-xl bg-white/15 border border-white/25 text-white placeholder:text-white/60 px-4 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
                />
                <button
                  type="submit"
                  className="w-11 h-11 rounded-xl bg-blue-600 hover:bg-blue-700 text-white flex items-center justify-center cursor-pointer"
                  aria-label="Send reply"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </>
          )}
        </div>

        {/* Owner Viewers Drawer */}
        {isOwner && showViewers && (
          <div className="absolute inset-x-0 bottom-0 z-20 max-h-[55%] bg-[#11151E] text-slate-100 rounded-t-3xl p-5 flex flex-col gap-3 border-t border-slate-700">
            <div className="flex items-center justify-between">
              <h4 className="font-display font-semibold text-sm">Story Viewers ({story.viewers?.length || 0})</h4>
              <button
                type="button"
                onClick={() => setShowViewers(false)}
                className="text-xs text-slate-400 hover:text-white cursor-pointer"
              >
                Close
              </button>
            </div>
            <div className="overflow-y-auto space-y-2.5">
              {(story.viewers || []).length === 0 ? (
                <p className="text-xs text-slate-400 py-4 text-center">No viewers yet.</p>
              ) : (
                (story.viewers || []).map((v) => (
                  <div key={v.id} className="flex items-center gap-3">
                    <Avatar user={v} size="sm" />
                    <div className="min-w-0">
                      <div className="text-sm font-medium truncate">{v.displayName}</div>
                      <div className="text-xs text-slate-400 truncate">@{v.username}</div>
                    </div>
                  </div>
                ))
              )}
              {story.replies.length > 0 && (
                <div className="pt-3 border-t border-slate-800 space-y-2">
                  <div className="text-xs font-semibold text-slate-400">Replies</div>
                  {story.replies.map((rp) => (
                    <div key={rp.id} className="text-xs text-slate-200">
                      <span className="font-semibold">@{rp.user?.username}:</span> {rp.text}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

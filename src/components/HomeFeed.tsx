import {
  Bookmark,
  Flag,
  Heart,
  MessageCircle,
  MoreHorizontal,
  Plus,
  Send,
  Trash2,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { api, FILTER_STYLES, timeAgo } from '../lib/api';
import type { PostItem, PublicUser, SelfUser, StoryItem } from '../types';
import { Avatar, VerifiedBadge } from './Avatar';

interface HomeFeedProps {
  me: SelfUser;
  stories: StoryItem[];
  onOpenStory: (index: number) => void;
  onOpenCreateStory: () => void;
  onOpenUser: (userId: string) => void;
  onViewProfilePicture: (user: PublicUser) => void;
  onSearchTag: (tag: string) => void;
  onToast: (msg: string) => void;
  refreshTick: number;
}

export function HomeFeed({
  me,
  stories,
  onOpenStory,
  onOpenCreateStory,
  onOpenUser,
  onViewProfilePicture,
  onSearchTag,
  onToast,
  refreshTick,
}: HomeFeedProps) {
  const [filter, setFilter] = useState<'for-you' | 'following' | 'trending'>('for-you');
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [openCommentsId, setOpenCommentsId] = useState<string | null>(null);
  const [commentText, setCommentText] = useState('');
  const [menuPostId, setMenuPostId] = useState<string | null>(null);

  async function loadPosts(reset = true) {
    if (reset) setLoading(true);
    else setLoadingMore(true);
    try {
      const offset = reset ? 0 : posts.length;
      const res = await api<{ posts: PostItem[]; hasMore: boolean }>(
        `/api/posts?filter=${filter}&offset=${offset}&limit=8`,
      );
      setPosts((prev) => (reset ? res.posts : [...prev, ...res.posts]));
      setHasMore(res.hasMore);
    } catch {
      onToast('Could not load feed');
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }

  useEffect(() => {
    loadPosts(true);
  }, [filter, refreshTick]);

  async function toggleLike(post: PostItem) {
    try {
      const res = await api<{ liked: boolean; likesCount: number }>(`/api/posts/${post.id}/like`, {
        method: 'POST',
      });
      setPosts((prev) =>
        prev.map((p) =>
          p.id === post.id ? { ...p, likedByMe: res.liked, likesCount: res.likesCount } : p,
        ),
      );
    } catch {
      onToast('Failed to update like');
    }
  }

  async function toggleSave(post: PostItem) {
    try {
      const res = await api<{ saved: boolean }>(`/api/posts/${post.id}/save`, { method: 'POST' });
      setPosts((prev) =>
        prev.map((p) => (p.id === post.id ? { ...p, savedByMe: res.saved } : p)),
      );
      onToast(res.saved ? 'Saved to bookmarks' : 'Removed from bookmarks');
    } catch {
      onToast('Failed to save post');
    }
  }

  async function sharePost(post: PostItem) {
    try {
      const res = await api<{ sharesCount: number }>(`/api/posts/${post.id}/share`, { method: 'POST' });
      setPosts((prev) =>
        prev.map((p) => (p.id === post.id ? { ...p, sharesCount: res.sharesCount } : p)),
      );
      const url = `${window.location.origin}/?post=${post.id}`;
      await navigator.clipboard?.writeText(url).catch(() => {});
      onToast('Post link copied to clipboard');
    } catch {
      onToast('Could not share post');
    }
  }

  async function submitComment(e: FormEvent, postId: string) {
    e.preventDefault();
    if (!commentText.trim()) return;
    try {
      const res = await api<{ comment: PostItem['comments'][number] }>(`/api/posts/${postId}/comment`, {
        method: 'POST',
        body: JSON.stringify({ text: commentText }),
      });
      setPosts((prev) =>
        prev.map((p) =>
          p.id === postId ? { ...p, comments: [...p.comments, res.comment] } : p,
        ),
      );
      setCommentText('');
    } catch {
      onToast('Could not post comment');
    }
  }

  async function deletePost(postId: string) {
    try {
      await api(`/api/posts/${postId}`, { method: 'DELETE' });
      setPosts((prev) => prev.filter((p) => p.id !== postId));
      setMenuPostId(null);
      onToast('Post deleted');
    } catch {
      onToast('Could not delete post');
    }
  }

  async function reportPost(postId: string) {
    try {
      await api('/api/reports', {
        method: 'POST',
        body: JSON.stringify({
          targetType: 'post',
          targetId: postId,
          reason: 'Reported from Home Feed for review',
        }),
      });
      setMenuPostId(null);
      onToast('Report submitted to moderation team');
    } catch {
      onToast('Could not submit report');
    }
  }

  function renderCaption(text: string) {
    const parts = text.split(/(#[a-zA-Z0-9_]+)/g);
    return parts.map((part, i) =>
      part.startsWith('#') ? (
        <button
          key={i}
          type="button"
          onClick={() => onSearchTag(part.slice(1))}
          className="text-blue-600 dark:text-blue-400 hover:underline font-medium cursor-pointer"
        >
          {part}
        </button>
      ) : (
        <span key={i}>{part}</span>
      ),
    );
  }

  return (
    <div className="space-y-6 pb-8">
      {/* Stories Rail */}
      <section aria-label="Stories" className="flex items-center gap-4 overflow-x-auto no-scrollbar pb-1">
        <button
          type="button"
          onClick={onOpenCreateStory}
          className="flex flex-col items-center gap-1.5 shrink-0 cursor-pointer group"
        >
          <div className="relative">
            <Avatar user={me} size="lg" />
            <span className="absolute -bottom-0.5 -right-0.5 w-6 h-6 rounded-full bg-blue-600 text-white border-2 border-slate-50 dark:border-[#090B10] flex items-center justify-center group-hover:scale-105 transition-transform">
              <Plus className="w-3.5 h-3.5" />
            </span>
          </div>
          <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400 w-16 truncate text-center">
            Your story
          </span>
        </button>

        {stories.map((story, idx) => (
          <button
            key={story.id}
            type="button"
            onClick={() => onOpenStory(idx)}
            className="flex flex-col items-center gap-1.5 shrink-0 cursor-pointer"
          >
            <Avatar
              user={story.author}
              size="lg"
              ring={story.seenByMe ? 'seen' : 'unseen'}
            />
            <span className="text-[11px] font-medium text-slate-700 dark:text-slate-300 w-16 truncate text-center">
              {story.author?.username || 'story'}
            </span>
          </button>
        ))}
      </section>

      {/* Feed Filter Tabs */}
      <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-[#11151E] w-fit">
        {([
          ['for-you', 'For You'],
          ['following', 'Following'],
          ['trending', 'Trending'],
        ] as const).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setFilter(key)}
            className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              filter === key
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Posts List */}
      {loading ? (
        <div className="space-y-5">
          {[1, 2].map((i) => (
            <div key={i} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11151E] p-4 space-y-4 animate-pulse">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-full bg-slate-200 dark:bg-slate-800" />
                <div className="space-y-2 flex-1">
                  <div className="h-3 w-32 rounded bg-slate-200 dark:bg-slate-800" />
                  <div className="h-2.5 w-20 rounded bg-slate-200 dark:bg-slate-800" />
                </div>
              </div>
              <div className="aspect-[4/3] w-full rounded-xl bg-slate-200 dark:bg-slate-800" />
            </div>
          ))}
        </div>
      ) : posts.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11151E] p-12 text-center space-y-2">
          <p className="font-display font-semibold text-base">No posts here yet</p>
          <p className="text-sm text-slate-500">Follow more creators or share your first post using the Create tab.</p>
        </div>
      ) : (
        <div className="space-y-6">
          {posts.map((post) => {
            const filterCss = FILTER_STYLES[post.filter || 'none']?.css || 'none';
            const canDelete = post.authorId === me.id || me.role === 'admin';
            return (
              <article
                key={post.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11151E] overflow-hidden animate-cx-in"
              >
                {/* Header */}
                <div className="flex items-center justify-between px-4 py-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar
                      user={post.author}
                      size="md"
                      showOnline
                      onClick={() => post.author && onViewProfilePicture(post.author)}
                    />
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => post.author && onOpenUser(post.author.id)}
                        className="flex items-center gap-1 text-sm font-semibold hover:underline truncate cursor-pointer"
                      >
                        <span className="truncate">{post.author?.displayName}</span>
                        {post.author?.isVerified && <VerifiedBadge className="w-3.5 h-3.5" />}
                      </button>
                      <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        @{post.author?.username} · {timeAgo(post.createdAt)}
                        {post.location ? ` · ${post.location}` : ''}
                      </div>
                    </div>
                  </div>

                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setMenuPostId(menuPostId === post.id ? null : post.id)}
                      className="w-9 h-9 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-500 cursor-pointer"
                      aria-label="Post options"
                    >
                      <MoreHorizontal className="w-5 h-5" />
                    </button>
                    {menuPostId === post.id && (
                      <div className="absolute right-0 mt-1 w-44 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151A26] shadow-xl py-1 z-20">
                        <button
                          type="button"
                          onClick={() => reportPost(post.id)}
                          className="w-full px-3.5 py-2 text-left text-xs font-medium text-amber-600 dark:text-amber-400 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                        >
                          <Flag className="w-3.5 h-3.5" />
                          Report post
                        </button>
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => deletePost(post.id)}
                            className="w-full px-3.5 py-2 text-left text-xs font-medium text-rose-600 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Delete post
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Media */}
                {post.mediaUrl && post.mediaType === 'image' && (
                  <div
                    className="w-full bg-slate-100 dark:bg-slate-950 overflow-hidden"
                    onDoubleClick={() => !post.likedByMe && toggleLike(post)}
                  >
                    <img
                      src={post.mediaUrl}
                      alt={post.caption || 'Post image'}
                      referrerPolicy="no-referrer"
                      className="w-full max-h-[560px] object-cover"
                      style={{ filter: filterCss }}
                    />
                  </div>
                )}
                {post.mediaUrl && post.mediaType === 'video' && (
                  <div className="w-full bg-black">
                    <video
                      src={post.mediaUrl}
                      controls
                      playsInline
                      className="w-full max-h-[560px] object-contain"
                      style={{ filter: filterCss }}
                    />
                  </div>
                )}

                {/* Actions */}
                <div className="px-4 pt-3 pb-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => toggleLike(post)}
                        className={`h-10 px-2.5 rounded-xl flex items-center gap-1.5 text-xs font-semibold tabular-nums transition-colors cursor-pointer ${
                          post.likedByMe
                            ? 'text-rose-600 bg-rose-500/10'
                            : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <Heart className={`w-5 h-5 ${post.likedByMe ? 'fill-rose-600' : ''}`} />
                        <span>{post.likesCount}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setOpenCommentsId(openCommentsId === post.id ? null : post.id)
                        }
                        className="h-10 px-2.5 rounded-xl flex items-center gap-1.5 text-xs font-semibold tabular-nums text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                      >
                        <MessageCircle className="w-5 h-5" />
                        <span>{post.comments.length}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => sharePost(post)}
                        className="h-10 px-2.5 rounded-xl flex items-center gap-1.5 text-xs font-semibold tabular-nums text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                      >
                        <Send className="w-4.5 h-4.5" />
                        <span>{post.sharesCount}</span>
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleSave(post)}
                      className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                        post.savedByMe
                          ? 'text-blue-600 dark:text-blue-400 bg-blue-500/10'
                          : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                      aria-label="Save post"
                    >
                      <Bookmark className={`w-5 h-5 ${post.savedByMe ? 'fill-current' : ''}`} />
                    </button>
                  </div>

                  {/* Caption */}
                  {post.caption && (
                    <p className="text-sm leading-relaxed text-slate-800 dark:text-slate-200">
                      <button
                        type="button"
                        onClick={() => post.author && onOpenUser(post.author.id)}
                        className="font-semibold mr-1.5 hover:underline cursor-pointer"
                      >
                        {post.author?.username}
                      </button>
                      {renderCaption(post.caption)}
                    </p>
                  )}

                  {/* Tagged users */}
                  {post.taggedUsers && post.taggedUsers.length > 0 && (
                    <div className="text-xs text-slate-500">
                      Tagged:{' '}
                      {post.taggedUsers.map((tu, idx) => (
                        <button
                          key={tu.id}
                          type="button"
                          onClick={() => onOpenUser(tu.id)}
                          className="text-blue-600 dark:text-blue-400 hover:underline mr-1.5 cursor-pointer"
                        >
                          @{tu.username}
                          {idx < post.taggedUsers!.length - 1 ? ',' : ''}
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Comments */}
                  {openCommentsId === post.id && (
                    <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                      <div className="space-y-2 max-h-48 overflow-y-auto">
                        {post.comments.length === 0 ? (
                          <p className="text-xs text-slate-500">No comments yet. Start the conversation.</p>
                        ) : (
                          post.comments.map((c) => (
                            <div key={c.id} className="flex items-start gap-2.5 text-xs">
                              <Avatar user={c.author} size="xs" />
                              <div className="flex-1 min-w-0">
                                <span className="font-semibold mr-1.5">{c.author?.username}</span>
                                <span className="text-slate-700 dark:text-slate-300">{c.text}</span>
                                <span className="text-slate-400 ml-1.5">{timeAgo(c.createdAt)}</span>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                      <form onSubmit={(e) => submitComment(e, post.id)} className="flex gap-2">
                        <input
                          type="text"
                          value={commentText}
                          onChange={(e) => setCommentText(e.target.value)}
                          placeholder="Add a comment..."
                          className="flex-1 h-9 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#090B10] px-3 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                        <button
                          type="submit"
                          className="px-3.5 h-9 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
                        >
                          Post
                        </button>
                      </form>
                    </div>
                  )}
                </div>
              </article>
            );
          })}

          {hasMore && (
            <button
              type="button"
              disabled={loadingMore}
              onClick={() => loadPosts(false)}
              className="w-full h-11 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11151E] hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold cursor-pointer"
            >
              {loadingMore ? 'Loading...' : 'Load more posts'}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

import {
  Bookmark,
  Edit3,
  Eye,
  Film,
  Grid,
  Link2,
  Lock,
  MessageCircle,
  QrCode,
  Settings,
  ShieldAlert,
  Share2,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import QRCode from 'qrcode';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { api, formatExactDate, readFileAsDataUrl, uploadDataUrl } from '../lib/api';
import type { PostItem, ProfilePictureViewItem, PublicUser, ReelItem, SelfUser } from '../types';
import { Avatar, VerifiedBadge } from './Avatar';

interface ProfileViewProps {
  me: SelfUser;
  targetUserId: string;
  onUpdatedMe: (u: SelfUser) => void;
  onStartChat: (userId: string) => void;
  onViewProfilePicture: (user: PublicUser) => void;
  onOpenSettings: () => void;
  lastWsEvent: { event: string; payload: Record<string, unknown> } | null;
  onToast: (msg: string) => void;
}

export function ProfileView({
  me,
  targetUserId,
  onUpdatedMe,
  onStartChat,
  onViewProfilePicture,
  onOpenSettings,
  lastWsEvent,
  onToast,
}: ProfileViewProps) {
  const isOwner = targetUserId === me.id;
  const [profile, setProfile] = useState<PublicUser | null>(isOwner ? me : null);
  const [canViewContent, setCanViewContent] = useState(true);
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [reels, setReels] = useState<ReelItem[]>([]);
  const [savedPosts, setSavedPosts] = useState<PostItem[]>([]);
  const [tab, setTab] = useState<'posts' | 'reels' | 'saved'>('posts');
  const [viewsCount, setViewsCount] = useState<number>(me.profilePictureViewsCount || 0);
  const [showViewersModal, setShowViewersModal] = useState(false);
  const [viewersList, setViewersList] = useState<ProfilePictureViewItem[]>([]);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showQrModal, setShowQrModal] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [editForm, setEditForm] = useState({
    displayName: me.displayName,
    username: me.username,
    bio: me.bio,
    website: me.website,
    avatarUrl: me.avatarUrl,
    coverUrl: me.coverUrl,
  });

  const avatarFileRef = useRef<HTMLInputElement | null>(null);
  const coverFileRef = useRef<HTMLInputElement | null>(null);

  async function loadProfile() {
    try {
      const res = await api<{
        user: PublicUser;
        canViewContent: boolean;
        posts: PostItem[];
        reels: ReelItem[];
        profilePictureViewsCount?: number;
      }>(`/api/users/${targetUserId}`);
      setProfile(res.user);
      setCanViewContent(res.canViewContent);
      setPosts(res.posts);
      setReels(res.reels);
      if (typeof res.profilePictureViewsCount === 'number') {
        setViewsCount(res.profilePictureViewsCount);
      }
      if (isOwner) {
        const savedRes = await api<{ posts: PostItem[] }>('/api/posts?saved=true&limit=30');
        setSavedPosts(savedRes.posts);
      }
    } catch {
      onToast('Could not load profile');
    }
  }

  useEffect(() => {
    loadProfile();
  }, [targetUserId]);

  // Real-time update for Profile Picture Views (owner only)
  useEffect(() => {
    if (!isOwner || !lastWsEvent || lastWsEvent.event !== 'profile_view:new') return;
    const payload = lastWsEvent.payload as unknown as ProfilePictureViewItem & { totalCount: number };
    setViewsCount(payload.totalCount);
    setViewersList((prev) => (prev.some((v) => v.id === payload.id) ? prev : [payload, ...prev]));
  }, [lastWsEvent, isOwner]);

  async function openViewersModal() {
    if (!isOwner) {
      onToast('Only the profile picture owner can view their viewer list.');
      return;
    }
    setShowViewersModal(true);
    try {
      const res = await api<{ totalCount: number; views: ProfilePictureViewItem[] }>(
        `/api/users/${me.id}/profile-picture/views`,
      );
      setViewsCount(res.totalCount);
      setViewersList(res.views);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not load viewers');
    }
  }

  async function toggleFollow() {
    if (!profile) return;
    try {
      const res = await api<{ isFollowing: boolean; followersCount: number }>(
        `/api/users/${profile.id}/follow`,
        { method: 'POST' },
      );
      setProfile({ ...profile, isFollowing: res.isFollowing, followersCount: res.followersCount });
      loadProfile();
    } catch {
      onToast('Could not update follow');
    }
  }

  async function toggleSafety(action: 'block' | 'mute' | 'restrict') {
    if (!profile) return;
    try {
      const res = await api<{ active: boolean; user: SelfUser }>(`/api/users/${profile.id}/safety`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      });
      onUpdatedMe(res.user);
      setProfile({
        ...profile,
        isBlocked: action === 'block' ? res.active : profile.isBlocked,
        isMuted: action === 'mute' ? res.active : profile.isMuted,
        isRestricted: action === 'restrict' ? res.active : profile.isRestricted,
      });
      onToast(res.active ? `User ${action}ed` : `User un${action}ed`);
    } catch {
      onToast('Action failed');
    }
  }

  async function openQr() {
    if (!profile) return;
    const url = `${window.location.origin}/?profile=${profile.username}`;
    try {
      const dataUrl = await QRCode.toDataURL(url, { width: 220, margin: 2 });
      setQrDataUrl(dataUrl);
      setShowQrModal(true);
    } catch {
      onToast('Could not generate QR code');
    }
  }

  async function saveProfile(e: FormEvent) {
    e.preventDefault();
    try {
      const res = await api<{ user: SelfUser }>('/api/me', {
        method: 'PATCH',
        body: JSON.stringify(editForm),
      });
      onUpdatedMe(res.user);
      setProfile(res.user);
      setShowEditModal(false);
      onToast('Profile updated');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Update failed');
    }
  }

  async function uploadProfileImage(kind: 'avatar' | 'cover', file?: File) {
    if (!file) return;
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const up = await uploadDataUrl(dataUrl);
      setEditForm((prev) => ({
        ...prev,
        [kind === 'avatar' ? 'avatarUrl' : 'coverUrl']: up.url,
      }));
      onToast(`${kind === 'avatar' ? 'Profile photo' : 'Cover photo'} uploaded`);
    } catch {
      onToast('Upload failed');
    }
  }

  if (!profile) {
    return <div className="p-10 text-center text-sm text-slate-500">Loading profile...</div>;
  }

  const profileLink = `${window.location.origin}/?profile=${profile.username}`;

  return (
    <div className="space-y-6 pb-8">
      {/* Cover + Profile Header Card */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11151E] overflow-hidden">
        <div className="relative h-44 sm:h-52 bg-slate-200 dark:bg-slate-900">
          {profile.coverUrl && (
            <img
              src={profile.coverUrl}
              alt={`${profile.displayName} cover`}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/50 to-transparent" />
        </div>

        <div className="px-5 sm:px-6 pb-6">
          <div className="flex flex-wrap items-end justify-between gap-4 -mt-12 relative z-10 mb-4">
            <div className="rounded-full border-4 border-white dark:border-[#11151E]">
              <Avatar
                user={profile}
                size="2xl"
                showOnline
                onClick={() => onViewProfilePicture(profile)}
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {isOwner ? (
                <>
                  <button
                    type="button"
                    onClick={openViewersModal}
                    className="h-10 px-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Eye className="w-4 h-4" />
                    Profile Picture Views ({viewsCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditForm({
                        displayName: me.displayName,
                        username: me.username,
                        bio: me.bio,
                        website: me.website,
                        avatarUrl: me.avatarUrl,
                        coverUrl: me.coverUrl,
                      });
                      setShowEditModal(true);
                    }}
                    className="h-10 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={onOpenSettings}
                    className="w-10 h-10 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
                    aria-label="Privacy & Settings"
                  >
                    <Settings className="w-4 h-4" />
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={toggleFollow}
                    className={`h-10 px-4 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                      profile.isFollowing
                        ? 'border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                        : 'bg-blue-600 hover:bg-blue-700 text-white'
                    }`}
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    {profile.isFollowing ? 'Following' : 'Follow'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onStartChat(profile.id)}
                    className="h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    Message
                  </button>
                  <button
                    type="button"
                    onClick={() => onViewProfilePicture(profile)}
                    className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    title="Inspect full profile picture"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Photo
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={openQr}
                className="w-10 h-10 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
                aria-label="Share QR Code"
              >
                <QrCode className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center gap-1.5">
              <h1 className="font-display text-xl font-bold tracking-tight">{profile.displayName}</h1>
              {profile.isVerified && <VerifiedBadge className="w-5 h-5" />}
              {profile.isPrivate && (
                <Lock className="w-4 h-4 text-slate-400" aria-label="Private account" />
              )}
            </div>
            <div className="text-sm text-slate-500 dark:text-slate-400">@{profile.username}</div>
            {profile.bio && (
              <p className="text-sm text-slate-700 dark:text-slate-300 max-w-2xl leading-relaxed">
                {profile.bio}
              </p>
            )}
            {profile.website && (
              <a
                href={profile.website.startsWith('http') ? profile.website : `https://${profile.website}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
              >
                <Link2 className="w-3.5 h-3.5" />
                {profile.website.replace(/^https?:\/\//, '')}
              </a>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-6 mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 text-sm">
            <div>
              <span className="font-bold tabular-nums">{profile.postsCount}</span>{' '}
              <span className="text-slate-500 text-xs">posts</span>
            </div>
            <div>
              <span className="font-bold tabular-nums">{profile.followersCount}</span>{' '}
              <span className="text-slate-500 text-xs">followers</span>
            </div>
            <div>
              <span className="font-bold tabular-nums">{profile.followingCount}</span>{' '}
              <span className="text-slate-500 text-xs">following</span>
            </div>
            {isOwner && (
              <button
                type="button"
                onClick={openViewersModal}
                className="hover:underline cursor-pointer text-left"
              >
                <span className="font-bold tabular-nums text-blue-600 dark:text-blue-400">{viewsCount}</span>{' '}
                <span className="text-slate-500 text-xs">profile picture views</span>
              </button>
            )}
          </div>

          {!isOwner && (
            <div className="flex flex-wrap items-center gap-3 mt-4 text-xs">
              <button
                type="button"
                onClick={() => toggleSafety('mute')}
                className="text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
              >
                {profile.isMuted ? 'Unmute' : 'Mute'}
              </button>
              <span className="text-slate-300 dark:text-slate-700">·</span>
              <button
                type="button"
                onClick={() => toggleSafety('restrict')}
                className="text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
              >
                {profile.isRestricted ? 'Unrestrict' : 'Restrict'}
              </button>
              <span className="text-slate-300 dark:text-slate-700">·</span>
              <button
                type="button"
                onClick={() => toggleSafety('block')}
                className="text-rose-600 hover:underline cursor-pointer"
              >
                {profile.isBlocked ? 'Unblock' : 'Block'}
              </button>
              <span className="text-slate-300 dark:text-slate-700">·</span>
              <button
                type="button"
                onClick={async () => {
                  await api('/api/reports', {
                    method: 'POST',
                    body: JSON.stringify({
                      targetType: 'user',
                      targetId: profile.id,
                      reason: 'Reported from profile page',
                    }),
                  });
                  onToast('User report submitted');
                }}
                className="text-amber-600 hover:underline flex items-center gap-1 cursor-pointer"
              >
                <ShieldAlert className="w-3.5 h-3.5" />
                Report
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Content Tabs */}
      {!canViewContent ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11151E] p-12 text-center space-y-2">
          <Lock className="w-8 h-8 mx-auto text-slate-400" />
          <p className="font-display font-semibold">This account is private</p>
          <p className="text-xs text-slate-500">Follow @{profile.username} to view their posts and reels.</p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-[#11151E] w-fit">
            <button
              type="button"
              onClick={() => setTab('posts')}
              className={`px-4 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                tab === 'posts'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500'
              }`}
            >
              <Grid className="w-3.5 h-3.5" />
              Posts ({posts.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('reels')}
              className={`px-4 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                tab === 'reels'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500'
              }`}
            >
              <Film className="w-3.5 h-3.5" />
              Reels ({reels.length})
            </button>
            {isOwner && (
              <button
                type="button"
                onClick={() => setTab('saved')}
                className={`px-4 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                  tab === 'saved'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-500'
                }`}
              >
                <Bookmark className="w-3.5 h-3.5" />
                Saved ({savedPosts.length})
              </button>
            )}
          </div>

          {tab === 'posts' && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {posts.length === 0 ? (
                <p className="col-span-full text-center text-xs text-slate-500 py-10">No posts yet.</p>
              ) : (
                posts.map((p) => (
                  <div
                    key={p.id}
                    className="aspect-square rounded-xl overflow-hidden bg-slate-200 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 relative group"
                  >
                    {p.mediaUrl ? (
                      <img
                        src={p.mediaUrl}
                        alt={p.caption}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="p-4 text-xs text-slate-700 dark:text-slate-300">{p.caption}</div>
                    )}
                    <div className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-4 text-white text-xs font-semibold tabular-nums">
                      <span>{p.likesCount} likes</span>
                      <span>{p.comments.length} comments</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'reels' && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {reels.length === 0 ? (
                <p className="col-span-full text-center text-xs text-slate-500 py-10">No reels yet.</p>
              ) : (
                reels.map((r) => (
                  <div key={r.id} className="aspect-[9/16] rounded-xl overflow-hidden bg-slate-900 relative">
                    <img src={r.mediaUrl} alt={r.caption} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                    <div className="absolute bottom-2 left-2 right-2 text-white text-xs font-semibold tabular-nums drop-shadow">
                      {r.viewsCount} views
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'saved' && isOwner && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {savedPosts.length === 0 ? (
                <p className="col-span-full text-center text-xs text-slate-500 py-10">
                  Bookmark posts to save them here.
                </p>
              ) : (
                savedPosts.map((p) => (
                  <div key={p.id} className="aspect-square rounded-xl overflow-hidden bg-slate-900 border border-slate-200 dark:border-slate-800">
                    <img src={p.mediaUrl} alt={p.caption} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      )}

      {/* Owner-Only Profile Picture Viewers Modal */}
      {showViewersModal && isOwner && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11151E] overflow-hidden max-h-[80vh] flex flex-col">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="font-display font-semibold text-base">Profile Picture Views</h3>
                <p className="text-xs text-slate-500">
                  Total in-app views: <span className="font-mono font-semibold tabular-nums">{viewsCount}</span> · Only visible to you
                </p>
              </div>
              <button type="button" onClick={() => setShowViewersModal(false)} className="cursor-pointer">
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/70">
              {viewersList.length === 0 ? (
                <p className="text-xs text-slate-500 p-8 text-center">
                  No profile picture views recorded yet. Views update in real time when someone opens your profile photo inside ConnectX.
                </p>
              ) : (
                viewersList.map((v) => (
                  <div key={v.id} className="px-5 py-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar user={v.viewer} size="sm" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1 text-sm font-semibold truncate">
                          <span>{v.viewer?.displayName}</span>
                          {v.viewer?.isVerified && <VerifiedBadge className="w-3.5 h-3.5" />}
                        </div>
                        <div className="text-xs text-slate-500 truncate">@{v.viewer?.username}</div>
                      </div>
                    </div>
                    <span className="text-[11px] font-mono text-slate-400 shrink-0 tabular-nums">
                      {formatExactDate(v.viewedAt)}
                    </span>
                  </div>
                ))
              )}
            </div>
            <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
              <span>Cooldown: {me.profileViewCooldownMinutes}m · {me.trackProfileViews ? 'Tracking ON' : 'Tracking OFF'}</span>
              <button
                type="button"
                onClick={() => {
                  setShowViewersModal(false);
                  onOpenSettings();
                }}
                className="font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
              >
                Privacy settings
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Profile Modal */}
      {showEditModal && isOwner && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form
            onSubmit={saveProfile}
            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11151E] p-5 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-semibold text-base">Edit Profile</h3>
              <button type="button" onClick={() => setShowEditModal(false)} className="cursor-pointer">
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>

            <div className="flex gap-2">
              <input
                ref={avatarFileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => uploadProfileImage('avatar', e.target.files?.[0])}
              />
              <input
                ref={coverFileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => uploadProfileImage('cover', e.target.files?.[0])}
              />
              <button
                type="button"
                onClick={() => avatarFileRef.current?.click()}
                className="flex-1 h-9 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                Upload Avatar
              </button>
              <button
                type="button"
                onClick={() => coverFileRef.current?.click()}
                className="flex-1 h-9 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                Upload Cover
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="text-xs font-medium text-slate-500">Display Name</label>
                <input
                  type="text"
                  required
                  value={editForm.displayName}
                  onChange={(e) => setEditForm({ ...editForm, displayName: e.target.value })}
                  className="mt-1 w-full h-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#090B10] px-3 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-500">Username</label>
                <input
                  type="text"
                  required
                  value={editForm.username}
                  onChange={(e) => setEditForm({ ...editForm, username: e.target.value })}
                  className="mt-1 w-full h-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#090B10] px-3 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-500">Bio</label>
                <textarea
                  rows={3}
                  value={editForm.bio}
                  onChange={(e) => setEditForm({ ...editForm, bio: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#090B10] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-500">Website</label>
                <input
                  type="text"
                  value={editForm.website}
                  onChange={(e) => setEditForm({ ...editForm, website: e.target.value })}
                  placeholder="https://example.com"
                  className="mt-1 w-full h-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#090B10] px-3 text-sm"
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full h-11 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold cursor-pointer"
            >
              Save Changes
            </button>
          </form>
        </div>
      )}

      {/* QR Code Share Modal */}
      {showQrModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-xs rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11151E] p-6 text-center space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-semibold text-sm">Share Profile QR</h3>
              <button type="button" onClick={() => setShowQrModal(false)} className="cursor-pointer">
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            {qrDataUrl && (
              <img src={qrDataUrl} alt="Profile QR code" className="mx-auto rounded-xl border border-slate-200" />
            )}
            <div className="text-xs font-medium text-slate-500">@{profile.username}</div>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(profileLink).catch(() => {});
                onToast('Profile link copied');
              }}
              className="w-full h-10 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5" />
              Copy Profile Link
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

import {
  Bell,
  Camera,
  Compass,
  Eye,
  Film,
  Home,
  MessageCircle,
  Moon,
  PlusSquare,
  Radio,
  Settings,
  ShieldCheck,
  Sun,
  User,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AdminDashboardView } from './components/AdminDashboardView';
import { AuthScreen } from './components/AuthScreen';
import { Avatar, VerifiedBadge } from './components/Avatar';
import { BrandLogo } from './components/BrandLogo';
import { CreateView } from './components/CreateModal';
import { ExploreView } from './components/ExploreView';
import { HomeFeed } from './components/HomeFeed';
import { LiveStreamsView } from './components/LiveStreamsView';
import { MessagesView } from './components/MessagesView';
import { NotificationsView } from './components/NotificationsView';
import { ProfileView } from './components/ProfileView';
import { ReelsView } from './components/ReelsView';
import { SettingsView } from './components/SettingsView';
import { SnapCameraView } from './components/SnapCameraView';
import { StoryViewer } from './components/StoryViewer';
import { api, createWebSocketUrl, getToken, I18N, setToken } from './lib/api';
import type { PublicUser, SelfUser, StoryItem, ViewMode } from './types';

export default function App() {
  const [me, setMe] = useState<SelfUser | null>(null);
  const [bootLoading, setBootLoading] = useState(true);
  const [darkMode, setDarkMode] = useState(true);
  const [view, setView] = useState<ViewMode>('home');
  const [createKind, setCreateKind] = useState<'post' | 'story' | 'reel'>('post');
  const [activeProfileId, setActiveProfileId] = useState<string>('');
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [exploreQuery, setExploreQuery] = useState('');
  const [stories, setStories] = useState<StoryItem[]>([]);
  const [storyViewerIndex, setStoryViewerIndex] = useState<number | null>(null);
  const [suggested, setSuggested] = useState<PublicUser[]>([]);
  const [hashtags, setHashtags] = useState<{ tag: string; count: number }[]>([]);
  const [photoModalUser, setPhotoModalUser] = useState<PublicUser | null>(null);
  const [photoTrackNote, setPhotoTrackNote] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);
  const [lastWsEvent, setLastWsEvent] = useState<{
    event: string;
    payload: Record<string, unknown>;
  } | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  // Sync dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) root.classList.add('dark');
    else root.classList.remove('dark');
  }, [darkMode]);

  const refreshMe = useCallback(async () => {
    try {
      const res = await api<{ user: SelfUser }>('/api/auth/me');
      setMe(res.user);
      return res.user;
    } catch {
      setMe(null);
      return null;
    }
  }, []);

  const loadAuxData = useCallback(async () => {
    try {
      const [storiesRes, exploreRes] = await Promise.all([
        api<{ stories: StoryItem[] }>('/api/stories'),
        api<{ suggestedUsers: PublicUser[]; trendingHashtags: { tag: string; count: number }[] }>(
          '/api/explore',
        ),
      ]);
      setStories(storiesRes.stories);
      setSuggested(exploreRes.suggestedUsers.slice(0, 4));
      setHashtags(exploreRes.trendingHashtags.slice(0, 6));
    } catch {
      // ignore if signed out
    }
  }, []);

  // Boot session check
  useEffect(() => {
    (async () => {
      const u = await refreshMe();
      if (u) {
        setActiveProfileId(u.id);
        await loadAuxData();
      }
      setBootLoading(false);
    })();
  }, [refreshMe, loadAuxData]);

  // Real-time WebSocket connection
  useEffect(() => {
    if (!me) {
      wsRef.current?.close();
      wsRef.current = null;
      return;
    }
    const token = getToken();
    if (!token) return;
    let closed = false;
    let retryTimer: number | null = null;

    function connect() {
      if (closed) return;
      const ws = new WebSocket(createWebSocketUrl(token!));
      wsRef.current = ws;

      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(String(ev.data)) as {
            event: string;
            payload: Record<string, unknown>;
          };
          setLastWsEvent(msg);

          if (msg.event === 'notification:new') {
            setMe((prev) =>
              prev ? { ...prev, unreadNotifications: (prev.unreadNotifications || 0) + 1 } : prev,
            );
            setRefreshTick((t) => t + 1);
            const text = String(msg.payload.text || 'New notification');
            showToast(text);
          }

          if (msg.event === 'profile_view:new') {
            const total = Number(msg.payload.totalCount || 0);
            setMe((prev) => (prev ? { ...prev, profilePictureViewsCount: total } : prev));
          }

          if (msg.event === 'screenshot:alert') {
            const by = (msg.payload.byUser as PublicUser | undefined)?.displayName || 'Someone';
            showToast(`Alert: ${by} may have captured your snap.`);
          }

          if (msg.event === 'chat:message') {
            const senderId = String(msg.payload.senderId || '');
            if (senderId !== me?.id) {
              setMe((prev) =>
                prev ? { ...prev, unreadMessages: (prev.unreadMessages || 0) + 1 } : prev,
              );
            }
          }

          if (msg.event === 'story:new') {
            loadAuxData();
          }
        } catch {
          // ignore malformed frame
        }
      };

      ws.onclose = () => {
        if (!closed) {
          retryTimer = window.setTimeout(connect, 2500);
        }
      };
    }

    connect();
    return () => {
      closed = true;
      if (retryTimer) window.clearTimeout(retryTimer);
      wsRef.current?.close();
    };
  }, [me?.id, loadAuxData, showToast]);

  // Genuine in-app profile picture view tracking when avatar modal opens
  async function handleViewProfilePicture(target: PublicUser) {
    setPhotoModalUser(target);
    setPhotoTrackNote(null);
    if (!me || target.id === me.id) {
      setPhotoTrackNote('This is your profile picture. Open Profile Picture Views to see who viewed it.');
      return;
    }
    try {
      const res = await api<{ recorded: boolean; reason?: string }>(
        `/api/users/${target.id}/profile-picture/view`,
        { method: 'POST' },
      );
      if (res.recorded) {
        setPhotoTrackNote('In-app view recorded.');
      } else if (res.reason === 'tracking_disabled') {
        setPhotoTrackNote('This user has profile picture view tracking turned off.');
      } else if (res.reason === 'cooldown_active') {
        setPhotoTrackNote('Already counted recently.');
      }
    } catch {
      // ignore tracking error visually
    }
  }

  async function handleStartChat(userId: string) {
    try {
      const res = await api<{ conversation: { id: string } }>('/api/conversations', {
        method: 'POST',
        body: JSON.stringify({ participantIds: [userId] }),
      });
      setActiveChatId(res.conversation.id);
      setView('messages');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Cannot start conversation');
    }
  }

  async function handleLogout() {
    await api('/api/auth/logout', { method: 'POST' }).catch(() => {});
    setToken(null);
    setMe(null);
    setView('home');
  }

  function openUser(userId: string) {
    setActiveProfileId(userId);
    setView(userId === me?.id ? 'profile' : 'user-profile');
  }

  if (bootLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-[#090B10] text-slate-500">
        <div className="flex items-center gap-3">
          <BrandLogo size={32} />
          <span className="font-display text-lg font-bold text-slate-900 dark:text-white">
            ConnectX
          </span>
        </div>
      </div>
    );
  }

  if (!me) {
    return (
      <AuthScreen
        onAuthenticated={async (user, notice) => {
          setMe(user);
          setActiveProfileId(user.id);
          setView('home');
          await loadAuxData();
          if (notice) showToast(notice);
        }}
      />
    );
  }

  const labels = I18N[me.language] || I18N.en;

  const sideNavItems: { id: ViewMode; label: string; icon: typeof Home; badge?: number }[] = [
    { id: 'home', label: labels.home, icon: Home },
    { id: 'explore', label: labels.explore, icon: Compass },
    { id: 'reels', label: labels.reels, icon: Film },
    { id: 'messages', label: labels.messages, icon: MessageCircle, badge: me.unreadMessages },
    { id: 'notifications', label: labels.notifications, icon: Bell, badge: me.unreadNotifications },
    { id: 'camera', label: labels.camera, icon: Camera },
    { id: 'live', label: labels.live, icon: Radio },
    { id: 'create', label: labels.create, icon: PlusSquare },
    { id: 'profile', label: labels.profile, icon: User },
    { id: 'settings', label: labels.settings, icon: Settings },
  ];

  if (me.role === 'admin') {
    sideNavItems.push({ id: 'admin', label: labels.admin, icon: ShieldCheck });
  }

  const mobileTabs: { id: ViewMode; label: string; icon: typeof Home }[] = [
    { id: 'home', label: labels.home, icon: Home },
    { id: 'explore', label: labels.explore, icon: Compass },
    { id: 'create', label: labels.create, icon: PlusSquare },
    { id: 'reels', label: labels.reels, icon: Film },
    { id: 'profile', label: labels.profile, icon: User },
  ];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#090B10] text-slate-900 dark:text-slate-100">
      {/* Top Bar (compact h-14, contains brand + Messaging icon in top nav per brief) */}
      <header className="sticky top-0 z-30 h-14 border-b border-slate-200 dark:border-slate-800/80 bg-white/85 dark:bg-[#090B10]/85 backdrop-blur-md">
        <div className="max-w-7xl mx-auto h-full px-4 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => setView('home')}
            className="flex items-center gap-2.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <BrandLogo size={28} />
            <span className="font-display text-lg font-bold tracking-tight">ConnectX</span>
          </button>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setView('camera')}
              className="w-10 h-10 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800/80 flex items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer"
              aria-label="Snap Camera"
            >
              <Camera className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => setView('live')}
              className="hidden sm:flex w-10 h-10 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800/80 items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer"
              aria-label="Live Streams"
            >
              <Radio className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              className="w-10 h-10 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800/80 flex items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer"
              aria-label="Toggle dark or light mode"
            >
              {darkMode ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
            </button>
            <button
              type="button"
              onClick={() => setView('notifications')}
              className="relative w-10 h-10 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800/80 flex items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer"
              aria-label="Notifications"
            >
              <Bell className="w-5 h-5" />
              {(me.unreadNotifications || 0) > 0 && (
                <span className="absolute top-1.5 right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {me.unreadNotifications}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setView('messages')}
              className="relative w-10 h-10 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800/80 flex items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer"
              aria-label="Messages"
            >
              <MessageCircle className="w-5 h-5" />
              {(me.unreadMessages || 0) > 0 && (
                <span className="absolute top-1.5 right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-blue-600 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {me.unreadMessages}
                </span>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Responsive Shell */}
      <div className="max-w-7xl mx-auto px-4 pt-5 pb-20 lg:pb-8 grid grid-cols-1 lg:grid-cols-[230px_minmax(0,1fr)] xl:grid-cols-[230px_minmax(0,1fr)_290px] gap-6">
        {/* Desktop Left Navigation Rail */}
        <aside className="hidden lg:flex flex-col gap-1 sticky top-[76px] h-[calc(100vh-96px)]">
          {sideNavItems.map((item) => {
            const Icon = item.icon;
            const active =
              view === item.id || (item.id === 'profile' && view === 'user-profile' && activeProfileId === me.id);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id === 'profile') setActiveProfileId(me.id);
                  if (item.id === 'create') setCreateKind('post');
                  setView(item.id);
                }}
                className={`w-full h-11 px-3.5 rounded-xl flex items-center justify-between text-sm font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-blue-600/12 text-blue-600 dark:text-blue-400 font-semibold'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/60 dark:hover:bg-[#11151E] hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <span className="flex items-center gap-3 truncate">
                  <Icon className="w-5 h-5 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge && item.badge > 0 ? (
                  <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {item.badge}
                  </span>
                ) : null}
              </button>
            );
          })}

          <div className="mt-auto pt-4 border-t border-slate-200 dark:border-slate-800/80">
            <button
              type="button"
              onClick={() => openUser(me.id)}
              className="w-full p-2 rounded-xl hover:bg-slate-200/60 dark:hover:bg-[#11151E] flex items-center gap-2.5 text-left cursor-pointer"
            >
              <Avatar user={me} size="sm" showOnline />
              <div className="min-w-0">
                <div className="text-xs font-semibold truncate">{me.displayName}</div>
                <div className="text-[11px] text-slate-500 truncate">@{me.username}</div>
              </div>
            </button>
          </div>
        </aside>

        {/* Central Content Stage */}
        <main className="min-w-0">
          {view === 'home' && (
            <HomeFeed
              me={me}
              stories={stories}
              onOpenStory={(idx) => setStoryViewerIndex(idx)}
              onOpenCreateStory={() => {
                setCreateKind('story');
                setView('create');
              }}
              onOpenUser={openUser}
              onViewProfilePicture={handleViewProfilePicture}
              onSearchTag={(tag) => {
                setExploreQuery(tag);
                setView('explore');
              }}
              onToast={showToast}
              refreshTick={refreshTick}
            />
          )}

          {view === 'explore' && (
            <ExploreView
              initialQuery={exploreQuery}
              onOpenUser={openUser}
              onViewProfilePicture={handleViewProfilePicture}
              onOpenReels={() => setView('reels')}
              onToast={showToast}
            />
          )}

          {view === 'create' && (
            <CreateView
              initialKind={createKind}
              onCreated={async (kind) => {
                await loadAuxData();
                setRefreshTick((t) => t + 1);
                if (kind === 'reel') setView('reels');
                else setView('home');
              }}
              onToast={showToast}
            />
          )}

          {view === 'reels' && (
            <ReelsView
              onOpenUser={openUser}
              onViewProfilePicture={handleViewProfilePicture}
              onToast={showToast}
              refreshTick={refreshTick}
            />
          )}

          {(view === 'profile' || view === 'user-profile') && (
            <ProfileView
              me={me}
              targetUserId={view === 'profile' ? me.id : activeProfileId || me.id}
              onUpdatedMe={(u) => setMe(u)}
              onStartChat={handleStartChat}
              onViewProfilePicture={handleViewProfilePicture}
              onOpenSettings={() => setView('settings')}
              lastWsEvent={lastWsEvent}
              onToast={showToast}
            />
          )}

          {view === 'messages' && (
            <MessagesView
              me={me}
              initialConversationId={activeChatId}
              wsSocket={wsRef.current}
              lastWsEvent={lastWsEvent}
              onOpenUser={openUser}
              onToast={showToast}
              onRefreshUnread={() => refreshMe()}
            />
          )}

          {view === 'notifications' && (
            <NotificationsView
              onOpenUser={openUser}
              onMarkAllRead={() =>
                setMe((prev) => (prev ? { ...prev, unreadNotifications: 0 } : prev))
              }
              onToast={showToast}
              refreshTick={refreshTick}
            />
          )}

          {view === 'camera' && <SnapCameraView onToast={showToast} />}

          {view === 'live' && (
            <LiveStreamsView
              me={me}
              wsSocket={wsRef.current}
              lastWsEvent={lastWsEvent}
              onToast={showToast}
            />
          )}

          {view === 'settings' && (
            <SettingsView
              me={me}
              darkMode={darkMode}
              onToggleTheme={() => setDarkMode((d) => !d)}
              onUpdatedMe={(u) => setMe(u)}
              onLogout={handleLogout}
              onToast={showToast}
            />
          )}

          {view === 'admin' && me.role === 'admin' && (
            <AdminDashboardView onToast={showToast} />
          )}
        </main>

        {/* Desktop Right Rail */}
        <aside className="hidden xl:flex flex-col gap-5 sticky top-[76px] h-fit">
          {/* Quick Profile Picture Views Insight Card */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11151E] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold">
                <Eye className="w-4 h-4 text-blue-500" />
                {labels.profileViews}
              </div>
              <span className="font-mono text-sm font-bold text-blue-600 dark:text-blue-400 tabular-nums">
                {me.profilePictureViewsCount || 0}
              </span>
            </div>
            <p className="text-xs text-slate-500 leading-relaxed">
              Owner-only real-time log of in-app profile picture views.
            </p>
            <button
              type="button"
              onClick={() => openUser(me.id)}
              className="w-full h-9 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
            >
              Open Viewer List
            </button>
          </div>

          {/* Suggested Accounts */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11151E] p-4 space-y-3">
            <h3 className="font-display font-semibold text-xs text-slate-500 uppercase tracking-wider">
              Suggested for you
            </h3>
            <div className="space-y-3">
              {suggested.map((u) => (
                <div key={u.id} className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Avatar user={u} size="sm" showOnline onClick={() => handleViewProfilePicture(u)} />
                    <button
                      type="button"
                      onClick={() => openUser(u.id)}
                      className="text-left min-w-0 cursor-pointer"
                    >
                      <div className="flex items-center gap-1 text-xs font-semibold truncate">
                        <span className="truncate">{u.displayName}</span>
                        {u.isVerified && <VerifiedBadge className="w-3.5 h-3.5" />}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">@{u.username}</div>
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await api<{ isFollowing: boolean }>(`/api/users/${u.id}/follow`, {
                        method: 'POST',
                      });
                      setSuggested((prev) =>
                        prev.map((item) =>
                          item.id === u.id ? { ...item, isFollowing: res.isFollowing } : item,
                        ),
                      );
                    }}
                    className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline shrink-0 cursor-pointer"
                  >
                    {u.isFollowing ? 'Following' : 'Follow'}
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Trending Hashtags */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11151E] p-4 space-y-2.5">
            <h3 className="font-display font-semibold text-xs text-slate-500 uppercase tracking-wider">
              Trending
            </h3>
            <div className="space-y-1.5">
              {hashtags.map((h) => (
                <button
                  key={h.tag}
                  type="button"
                  onClick={() => {
                    setExploreQuery(h.tag);
                    setView('explore');
                  }}
                  className="w-full flex items-center justify-between text-xs hover:text-blue-500 py-1 cursor-pointer"
                >
                  <span className="font-medium">#{h.tag}</span>
                  <span className="text-slate-400 tabular-nums">{h.count} posts</span>
                </button>
              ))}
            </div>
          </div>
        </aside>
      </div>

      {/* Mobile Bottom Navigation Bar — 5 exact main tabs */}
      <nav
        aria-label="Primary navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-16 pb-safe border-t border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-[#090B10]/90 backdrop-blur-md grid grid-cols-5 items-center"
      >
        {mobileTabs.map((t) => {
          const Icon = t.icon;
          const active =
            view === t.id || (t.id === 'profile' && view === 'user-profile' && activeProfileId === me.id);
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                if (t.id === 'profile') setActiveProfileId(me.id);
                if (t.id === 'create') setCreateKind('post');
                setView(t.id);
              }}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                active ? 'text-blue-600 dark:text-blue-400' : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[10px] font-medium tracking-tight">{t.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Story Viewer Modal */}
      {storyViewerIndex !== null && (
        <StoryViewer
          stories={stories}
          startIndex={storyViewerIndex}
          currentUserId={me.id}
          onClose={() => setStoryViewerIndex(null)}
          onUpdated={loadAuxData}
          onOpenUser={openUser}
          onToast={showToast}
        />
      )}

      {/* Full-Screen Profile Picture Viewer Modal (triggers genuine tracking) */}
      {photoModalUser && (
        <div
          className="fixed inset-0 z-50 bg-black/90 flex flex-col items-center justify-center p-6 space-y-5"
          onClick={() => setPhotoModalUser(null)}
        >
          <button
            type="button"
            onClick={() => setPhotoModalUser(null)}
            className="absolute top-5 right-5 w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
            aria-label="Close photo"
          >
            <X className="w-5 h-5" />
          </button>
          <div onClick={(e) => e.stopPropagation()} className="flex flex-col items-center gap-4">
            <div className="w-64 h-64 sm:w-80 sm:h-80 rounded-full overflow-hidden border-4 border-white/20 flex items-center justify-center bg-slate-900 shadow-2xl">
              {photoModalUser.avatarUrl ? (
                <img
                  src={photoModalUser.avatarUrl}
                  alt={photoModalUser.displayName}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <span
                  className="w-full h-full flex items-center justify-center text-6xl font-display font-bold text-white"
                  style={{ backgroundColor: photoModalUser.avatarColor }}
                >
                  {photoModalUser.displayName.slice(0, 2).toUpperCase()}
                </span>
              )}
            </div>
            <div className="text-center text-white space-y-1">
              <div className="flex items-center justify-center gap-1.5 text-lg font-display font-bold">
                <span>{photoModalUser.displayName}</span>
                {photoModalUser.isVerified && <VerifiedBadge className="w-5 h-5" />}
              </div>
              <div className="text-sm text-slate-400">@{photoModalUser.username}</div>
              {photoTrackNote && (
                <div className="text-xs text-blue-300 pt-2">{photoTrackNote}</div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold shadow-2xl border border-slate-700 dark:border-slate-200 max-w-[90vw] truncate"
        >
          {toast}
        </div>
      )}
    </div>
  );
}

import { Radio, Send, Users, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { api, timeAgo } from '../lib/api';
import type { LiveStreamItem, SelfUser } from '../types';
import { Avatar, VerifiedBadge } from './Avatar';

interface LiveStreamsViewProps {
  me: SelfUser;
  wsSocket: WebSocket | null;
  lastWsEvent: { event: string; payload: Record<string, unknown> } | null;
  onToast: (msg: string) => void;
}

export function LiveStreamsView({ me, wsSocket, lastWsEvent, onToast }: LiveStreamsViewProps) {
  const [streams, setStreams] = useState<LiveStreamItem[]>([]);
  const [active, setActive] = useState<LiveStreamItem | null>(null);
  const [showStart, setShowStart] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Social');
  const [chatText, setChatText] = useState('');

  async function loadStreams() {
    try {
      const res = await api<{ streams: LiveStreamItem[] }>('/api/live');
      setStreams(res.streams);
    } catch {
      onToast('Could not load live streams');
    }
  }

  useEffect(() => {
    loadStreams();
  }, []);

  useEffect(() => {
    if (!lastWsEvent) return;
    if (lastWsEvent.event === 'live:started' || lastWsEvent.event === 'live:ended') {
      loadStreams();
      if (lastWsEvent.event === 'live:ended' && active?.id === lastWsEvent.payload.streamId) {
        setActive(null);
      }
    }
    if (lastWsEvent.event === 'live:update') {
      const sid = String(lastWsEvent.payload.streamId);
      const count = Number(lastWsEvent.payload.viewersCount || 0);
      setStreams((prev) => prev.map((s) => (s.id === sid ? { ...s, viewersCount: count } : s)));
      if (active?.id === sid) setActive((a) => (a ? { ...a, viewersCount: count } : null));
    }
    if (lastWsEvent.event === 'live:chat') {
      const sid = String(lastWsEvent.payload.streamId);
      const message = lastWsEvent.payload.message as LiveStreamItem['chat'][number];
      if (active?.id === sid) {
        setActive((a) =>
          a && !a.chat.some((m) => m.id === message.id) ? { ...a, chat: [...a.chat, message] } : a,
        );
      }
    }
  }, [lastWsEvent, active?.id]);

  function joinStream(stream: LiveStreamItem) {
    setActive(stream);
    if (wsSocket && wsSocket.readyState === WebSocket.OPEN) {
      wsSocket.send(JSON.stringify({ event: 'live:join', payload: { streamId: stream.id } }));
    }
  }

  function leaveStream() {
    if (active && wsSocket && wsSocket.readyState === WebSocket.OPEN) {
      wsSocket.send(JSON.stringify({ event: 'live:leave', payload: { streamId: active.id } }));
    }
    setActive(null);
  }

  function sendChat(e: FormEvent) {
    e.preventDefault();
    if (!active || !chatText.trim() || !wsSocket || wsSocket.readyState !== WebSocket.OPEN) return;
    wsSocket.send(
      JSON.stringify({ event: 'live:chat', payload: { streamId: active.id, text: chatText } }),
    );
    setChatText('');
  }

  async function startLive(e: FormEvent) {
    e.preventDefault();
    try {
      const res = await api<{ stream: LiveStreamItem }>('/api/live', {
        method: 'POST',
        body: JSON.stringify({ title, category }),
      });
      setShowStart(false);
      setTitle('');
      await loadStreams();
      joinStream(res.stream);
      onToast('You are now live!');
    } catch {
      onToast('Could not start live stream');
    }
  }

  async function endLive(streamId: string) {
    try {
      await api(`/api/live/${streamId}/end`, { method: 'POST' });
      setActive(null);
      loadStreams();
      onToast('Live stream ended');
    } catch {
      onToast('Could not end stream');
    }
  }

  return (
    <div className="space-y-6 pb-8">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold tracking-tight">Live Streams</h2>
          <p className="text-xs text-slate-500">Broadcast in real time and chat live with viewers.</p>
        </div>
        <button
          type="button"
          onClick={() => setShowStart(true)}
          className="h-10 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
        >
          <Radio className="w-4 h-4" />
          Go Live
        </button>
      </div>

      {streams.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11151E] p-12 text-center text-sm text-slate-500">
          No live streams right now. Start one with Go Live.
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 gap-4">
          {streams.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => joinStream(s)}
              className="rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-950 text-left relative aspect-[16/10] group cursor-pointer"
            >
              <img
                src={s.coverUrl}
                alt={s.title}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover opacity-80 group-hover:scale-105 transition-transform duration-300"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/25 to-transparent" />
              <div className="absolute top-3 left-3 right-3 flex items-center justify-between text-[11px] font-semibold text-white">
                <span className="px-2 py-0.5 rounded-md bg-rose-600">LIVE</span>
                <span className="flex items-center gap-1 bg-black/50 backdrop-blur-md px-2 py-0.5 rounded-md tabular-nums">
                  <Users className="w-3 h-3" />
                  {s.viewersCount}
                </span>
              </div>
              <div className="absolute bottom-3 left-3 right-3 text-white space-y-1">
                <div className="font-display font-semibold text-sm line-clamp-1">{s.title}</div>
                <div className="flex items-center gap-1.5 text-xs text-white/80">
                  <span>{s.host?.displayName}</span>
                  {s.host?.isVerified && <VerifiedBadge className="w-3.5 h-3.5" />}
                  <span>·</span>
                  <span>{s.category}</span>
                </div>
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Active Live Room Modal */}
      {active && (
        <div className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-0 sm:p-6">
          <div className="w-full max-w-4xl h-full sm:h-[600px] sm:rounded-3xl overflow-hidden bg-[#11151E] border border-slate-800 grid md:grid-cols-[1fr_320px]">
            <div className="relative bg-black flex flex-col justify-between p-4">
              <img
                src={active.coverUrl}
                alt={active.title}
                className="absolute inset-0 w-full h-full object-cover opacity-70"
              />
              <div className="relative z-10 flex items-center justify-between text-white">
                <div className="flex items-center gap-2.5 bg-black/50 backdrop-blur-md px-3 py-1.5 rounded-xl">
                  <Avatar user={active.host} size="xs" />
                  <span className="text-xs font-semibold">{active.host?.displayName}</span>
                  <span className="px-1.5 py-0.5 rounded bg-rose-600 text-[10px] font-bold">LIVE</span>
                  <span className="text-xs font-mono tabular-nums">{active.viewersCount} watching</span>
                </div>
                <button
                  type="button"
                  onClick={leaveStream}
                  className="w-9 h-9 rounded-full bg-black/50 text-white flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="relative z-10 flex items-end justify-between text-white">
                <div>
                  <h3 className="font-display font-bold text-lg">{active.title}</h3>
                  <p className="text-xs text-white/75">Started {timeAgo(active.startedAt)} · {active.category}</p>
                </div>
                {(active.hostId === me.id || me.role === 'admin') && (
                  <button
                    type="button"
                    onClick={() => endLive(active.id)}
                    className="h-9 px-3.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-xs font-semibold cursor-pointer"
                  >
                    End Live
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-col border-l border-slate-800 bg-[#11151E] text-slate-100">
              <div className="px-4 py-3 border-b border-slate-800 text-xs font-semibold">Live Chat</div>
              <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
                {active.chat.length === 0 ? (
                  <p className="text-xs text-slate-500 text-center py-6">Say hello in live chat!</p>
                ) : (
                  active.chat.map((c) => (
                    <div key={c.id} className="text-xs">
                      <span className="font-semibold text-blue-400 mr-1.5">@{c.username}</span>
                      <span className="text-slate-200">{c.text}</span>
                    </div>
                  ))
                )}
              </div>
              <form onSubmit={sendChat} className="p-3 border-t border-slate-800 flex gap-2">
                <input
                  type="text"
                  value={chatText}
                  onChange={(e) => setChatText(e.target.value)}
                  placeholder="Write a message..."
                  className="flex-1 h-9 rounded-xl bg-slate-900 border border-slate-700 px-3 text-xs text-white focus:outline-none"
                />
                <button
                  type="submit"
                  className="w-9 h-9 rounded-xl bg-blue-600 hover:bg-blue-700 text-white flex items-center justify-center cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Start Live Modal */}
      {showStart && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form
            onSubmit={startLive}
            className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11151E] p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-semibold text-base">Start Live Stream</h3>
              <button type="button" onClick={() => setShowStart(false)} className="cursor-pointer">
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <div>
              <label className="text-xs font-medium text-slate-500">Title</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Late night Q&A"
                className="mt-1 w-full h-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#090B10] px-3 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-slate-500">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1 w-full h-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#090B10] px-3 text-sm"
              >
                <option value="Social">Social</option>
                <option value="Photography">Photography</option>
                <option value="Music">Music</option>
                <option value="Design">Design</option>
                <option value="Fitness">Fitness</option>
              </select>
            </div>
            <button
              type="submit"
              className="w-full h-10 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold cursor-pointer"
            >
              Start Broadcasting
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

import {
  AlertTriangle,
  Camera,
  Flame,
  RefreshCw,
  Send,
  Timer,
  Upload,
  X,
  Zap,
  ZapOff,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { api, FILTER_STYLES, readFileAsDataUrl, timeAgo, uploadDataUrl } from '../lib/api';
import type { PublicUser, SnapItem, StreakItem } from '../types';
import { Avatar } from './Avatar';

interface SnapCameraViewProps {
  onToast: (msg: string) => void;
}

export function SnapCameraView({ onToast }: SnapCameraViewProps) {
  const [subTab, setSubTab] = useState<'camera' | 'inbox'>('camera');
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [flashOn, setFlashOn] = useState(false);
  const [timerSec, setTimerSec] = useState(5);
  const [filterKey, setFilterKey] = useState('none');
  const [cameraActive, setCameraActive] = useState(false);
  const [capturedUrl, setCapturedUrl] = useState<string | null>(null);
  const [caption, setCaption] = useState('');
  const [friends, setFriends] = useState<PublicUser[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [sending, setSending] = useState(false);
  const [incoming, setIncoming] = useState<SnapItem[]>([]);
  const [streaks, setStreaks] = useState<StreakItem[]>([]);
  const [viewingSnap, setViewingSnap] = useState<SnapItem | null>(null);
  const [countdown, setCountdown] = useState(0);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  async function loadSnaps() {
    try {
      const [snapsRes, usersRes] = await Promise.all([
        api<{ incoming: SnapItem[]; streaks: StreakItem[] }>('/api/snaps'),
        api<{ users: PublicUser[] }>('/api/users'),
      ]);
      setIncoming(snapsRes.incoming);
      setStreaks(snapsRes.streaks);
      setFriends(usersRes.users);
    } catch {
      onToast('Could not load snaps');
    }
  }

  useEffect(() => {
    loadSnaps();
    return () => {
      stopCamera();
    };
  }, []);

  function stopCamera() {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCameraActive(false);
  }

  async function startCamera(mode: 'user' | 'environment' = facingMode) {
    stopCamera();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: mode },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
      setCameraActive(true);
    } catch {
      onToast('Camera permission unavailable — upload a photo instead.');
      setCameraActive(false);
    }
  }

  function flipCamera() {
    const next = facingMode === 'user' ? 'environment' : 'user';
    setFacingMode(next);
    if (cameraActive) startCamera(next);
  }

  function captureFrame() {
    const v = videoRef.current;
    if (!v || !cameraActive) return;
    const canvas = document.createElement('canvas');
    canvas.width = v.videoWidth || 720;
    canvas.height = v.videoHeight || 960;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
    setCapturedUrl(canvas.toDataURL('image/jpeg', 0.88));
    stopCamera();
  }

  async function handleFileSelect(file?: File) {
    if (!file) return;
    try {
      const dataUrl = await readFileAsDataUrl(file);
      setCapturedUrl(dataUrl);
      stopCamera();
    } catch {
      onToast('Could not load image');
    }
  }

  async function sendSnap() {
    if (!capturedUrl) return;
    if (selectedIds.length === 0) {
      onToast('Select at least one friend to send this snap.');
      return;
    }
    setSending(true);
    try {
      let mediaUrl = capturedUrl;
      if (capturedUrl.startsWith('data:')) {
        const up = await uploadDataUrl(capturedUrl);
        mediaUrl = up.url;
      }
      await api('/api/snaps', {
        method: 'POST',
        body: JSON.stringify({
          recipientIds: selectedIds,
          mediaUrl,
          mediaType: 'image',
          filter: filterKey,
          caption,
          durationSec: timerSec,
        }),
      });
      setCapturedUrl(null);
      setCaption('');
      setSelectedIds([]);
      onToast('Disappearing snap sent! Streak updated.');
      loadSnaps();
    } catch {
      onToast('Could not send snap');
    } finally {
      setSending(false);
    }
  }

  async function openSnap(snap: SnapItem) {
    setViewingSnap(snap);
    setCountdown(snap.durationSec);
    api(`/api/snaps/${snap.id}/view`, { method: 'POST' }).catch(() => {});
  }

  useEffect(() => {
    if (!viewingSnap) return;
    if (countdown <= 0) {
      setViewingSnap(null);
      loadSnaps();
      return;
    }
    const t = window.setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => window.clearTimeout(t);
  }, [viewingSnap, countdown]);

  async function triggerScreenshotAlert() {
    if (!viewingSnap) return;
    try {
      await api(`/api/snaps/${viewingSnap.id}/screenshot`, { method: 'POST' });
      onToast('Screenshot notification sent to sender.');
    } catch {
      onToast('Could not send screenshot alert');
    }
  }

  const filterCss = FILTER_STYLES[filterKey]?.css || 'none';

  return (
    <div className="space-y-5 pb-8">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-[#11151E]">
          <button
            type="button"
            onClick={() => setSubTab('camera')}
            className={`px-4 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
              subTab === 'camera'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-500'
            }`}
          >
            Camera
          </button>
          <button
            type="button"
            onClick={() => {
              setSubTab('inbox');
              loadSnaps();
            }}
            className={`px-4 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
              subTab === 'inbox'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-500'
            }`}
          >
            Snaps & Streaks ({incoming.length})
          </button>
        </div>
      </div>

      {subTab === 'camera' ? (
        <div className="grid lg:grid-cols-[1fr_320px] gap-6 items-start">
          {/* Camera Frame */}
          <div className="relative rounded-3xl overflow-hidden bg-slate-950 aspect-[3/4] max-h-[620px] w-full flex items-center justify-center border border-slate-800">
            {capturedUrl ? (
              <img
                src={capturedUrl}
                alt="Snap preview"
                className="w-full h-full object-cover"
                style={{ filter: filterCss }}
              />
            ) : cameraActive ? (
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="w-full h-full object-cover"
                style={{ filter: filterCss }}
              />
            ) : (
              <div className="text-center p-8 space-y-4 text-slate-300">
                <Camera className="w-12 h-12 mx-auto text-blue-400" />
                <div className="space-y-1">
                  <h3 className="font-display font-semibold text-lg text-white">Snap Camera</h3>
                  <p className="text-xs text-slate-400 max-w-xs mx-auto">
                    Capture with front/rear camera, apply live filters, set a disappearing timer, or upload a photo.
                  </p>
                </div>
                <div className="flex flex-wrap justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => startCamera()}
                    className="h-10 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
                  >
                    Open Camera
                  </button>
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="h-10 px-4 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Upload Photo
                  </button>
                </div>
              </div>
            )}

            {flashOn && capturedUrl && (
              <div className="absolute inset-0 bg-white/15 pointer-events-none" />
            )}

            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => handleFileSelect(e.target.files?.[0])}
            />

            {/* Top Controls */}
            <div className="absolute top-4 left-4 right-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setFlashOn((f) => !f)}
                  className={`w-10 h-10 rounded-full backdrop-blur-md flex items-center justify-center cursor-pointer ${
                    flashOn ? 'bg-amber-500 text-white' : 'bg-black/45 text-white'
                  }`}
                  aria-label="Toggle flash"
                >
                  {flashOn ? <Zap className="w-4 h-4" /> : <ZapOff className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => setTimerSec((t) => (t === 3 ? 5 : t === 5 ? 10 : 3))}
                  className="h-10 px-3 rounded-full bg-black/45 backdrop-blur-md text-white text-xs font-mono font-semibold flex items-center gap-1 cursor-pointer"
                  aria-label="Change disappearing timer"
                >
                  <Timer className="w-3.5 h-3.5" />
                  {timerSec}s
                </button>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={flipCamera}
                  className="w-10 h-10 rounded-full bg-black/45 backdrop-blur-md text-white flex items-center justify-center cursor-pointer"
                  aria-label="Flip front/rear camera"
                >
                  <RefreshCw className="w-4 h-4" />
                </button>
                {capturedUrl && (
                  <button
                    type="button"
                    onClick={() => setCapturedUrl(null)}
                    className="w-10 h-10 rounded-full bg-black/45 backdrop-blur-md text-white flex items-center justify-center cursor-pointer"
                    aria-label="Discard snap"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            {/* Bottom Shutter / Caption */}
            <div className="absolute bottom-4 inset-x-4 space-y-3">
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar justify-center">
                {Object.entries(FILTER_STYLES).map(([k, v]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setFilterKey(k)}
                    className={`px-3 py-1 rounded-lg text-[11px] font-semibold backdrop-blur-md whitespace-nowrap cursor-pointer ${
                      filterKey === k
                        ? 'bg-blue-600 text-white'
                        : 'bg-black/45 text-white/85 hover:bg-black/65'
                    }`}
                  >
                    {v.label}
                  </button>
                ))}
              </div>
              {cameraActive && !capturedUrl && (
                <div className="flex justify-center">
                  <button
                    type="button"
                    onClick={captureFrame}
                    className="w-16 h-16 rounded-full border-4 border-white bg-white/25 hover:bg-white/40 active:scale-95 transition-transform cursor-pointer"
                    aria-label="Capture photo"
                  />
                </div>
              )}
              {capturedUrl && (
                <input
                  type="text"
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  placeholder="Add a disappearing caption..."
                  className="w-full h-10 rounded-xl bg-black/60 backdrop-blur-md border border-white/20 text-white placeholder:text-white/60 px-3.5 text-sm focus:outline-none"
                />
              )}
            </div>
          </div>

          {/* Send Panel */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11151E] p-5 space-y-4">
            <h3 className="font-display font-semibold text-sm">Send disappearing snap</h3>
            <div className="space-y-2 max-h-72 overflow-y-auto">
              {friends.map((f) => {
                const picked = selectedIds.includes(f.id);
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() =>
                      setSelectedIds((prev) =>
                        picked ? prev.filter((id) => id !== f.id) : [...prev, f.id],
                      )
                    }
                    className={`w-full flex items-center justify-between p-2.5 rounded-xl border transition-colors cursor-pointer ${
                      picked
                        ? 'border-blue-500 bg-blue-500/10'
                        : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Avatar user={f} size="sm" />
                      <div className="text-left min-w-0">
                        <div className="text-xs font-semibold truncate">{f.displayName}</div>
                        <div className="text-[11px] text-slate-500 truncate">@{f.username}</div>
                      </div>
                    </div>
                    <span className={`text-xs font-semibold ${picked ? 'text-blue-500' : 'text-slate-400'}`}>
                      {picked ? 'Selected' : 'Select'}
                    </span>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              disabled={!capturedUrl || selectedIds.length === 0 || sending}
              onClick={sendSnap}
              className="w-full h-11 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
            >
              <Send className="w-4 h-4" />
              {sending ? 'Sending...' : `Send (${timerSec}s timer)`}
            </button>
          </div>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-6">
          {/* Unopened Snaps */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11151E] p-5 space-y-4">
            <h3 className="font-display font-semibold text-sm">Incoming Snaps</h3>
            {incoming.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">No unopened snaps right now.</p>
            ) : (
              <div className="space-y-2.5">
                {incoming.map((snp) => (
                  <button
                    key={snp.id}
                    type="button"
                    onClick={() => openSnap(snp)}
                    className="w-full flex items-center justify-between p-3 rounded-xl border border-blue-500/30 bg-blue-500/5 hover:bg-blue-500/10 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-3">
                      <Avatar user={snp.sender} size="sm" ring="unseen" />
                      <div className="text-left">
                        <div className="text-sm font-semibold">{snp.sender?.displayName}</div>
                        <div className="text-xs text-slate-500">
                          Tap to view · {snp.durationSec}s · {timeAgo(snp.createdAt)}
                        </div>
                      </div>
                    </div>
                    <span className="text-xs font-semibold text-blue-600 dark:text-blue-400">Open</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Snap Streaks */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11151E] p-5 space-y-4">
            <h3 className="font-display font-semibold text-sm flex items-center gap-2">
              <Flame className="w-4 h-4 text-amber-500" />
              Active Snap Streaks
            </h3>
            {streaks.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">
                Send disappearing snaps back and forth to build streaks.
              </p>
            ) : (
              <div className="space-y-2.5">
                {streaks.map((st) => (
                  <div
                    key={st.friendId}
                    className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-800"
                  >
                    <div className="flex items-center gap-3">
                      <Avatar user={st.friend} size="sm" />
                      <div>
                        <div className="text-sm font-semibold">{st.friend?.displayName}</div>
                        <div className="text-xs text-slate-500">Last snap {timeAgo(st.lastSnapAt)}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 font-mono text-sm font-semibold text-amber-500 tabular-nums">
                      <Flame className="w-4 h-4 fill-amber-500" />
                      {st.count}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Disappearing Snap Viewer */}
      {viewingSnap && (
        <div className="fixed inset-0 z-50 bg-black flex items-center justify-center p-4">
          <div className="relative w-full max-w-md aspect-[3/4] max-h-[85vh] rounded-3xl overflow-hidden bg-slate-900">
            <img
              src={viewingSnap.mediaUrl}
              alt="Disappearing snap"
              className="w-full h-full object-cover"
              style={{ filter: FILTER_STYLES[viewingSnap.filter || 'none']?.css || 'none' }}
            />
            <div className="absolute top-4 inset-x-4 flex items-center justify-between text-white">
              <div className="flex items-center gap-2 bg-black/50 backdrop-blur-md px-3 py-1.5 rounded-xl">
                <span className="text-xs font-semibold">{viewingSnap.sender?.displayName}</span>
                <span className="text-xs font-mono tabular-nums text-amber-300">{countdown}s</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={triggerScreenshotAlert}
                  className="h-9 px-3 rounded-xl bg-amber-500/90 hover:bg-amber-500 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
                  title="Notify sender of screen capture"
                >
                  <AlertTriangle className="w-3.5 h-3.5" />
                  Screenshot alert
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setViewingSnap(null);
                    loadSnaps();
                  }}
                  className="w-9 h-9 rounded-full bg-black/50 text-white flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            {viewingSnap.caption && (
              <div className="absolute bottom-6 inset-x-4 p-3 rounded-xl bg-black/60 backdrop-blur-md text-center text-white text-sm">
                {viewingSnap.caption}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

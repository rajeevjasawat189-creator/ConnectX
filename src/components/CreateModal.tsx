import { Film, Image, Sparkles, Upload } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { api, FILTER_STYLES, readFileAsDataUrl, uploadDataUrl } from '../lib/api';
import type { PublicUser } from '../types';

interface CreateViewProps {
  initialKind?: 'post' | 'story' | 'reel';
  onCreated: (kind: 'post' | 'story' | 'reel') => void;
  onToast: (msg: string) => void;
}

const STORY_GRADIENTS = [
  'linear-gradient(135deg, #0F172A, #1D4ED8)',
  'linear-gradient(135deg, #1E1B4B, #0EA5E9)',
  'linear-gradient(135deg, #064E3B, #0D9488)',
  'linear-gradient(135deg, #4C0519, #E11D48)',
];

export function CreateView({ initialKind = 'post', onCreated, onToast }: CreateViewProps) {
  const [kind, setKind] = useState<'post' | 'story' | 'reel'>(initialKind);
  const [caption, setCaption] = useState('');
  const [location, setLocation] = useState('');
  const [audioTrack, setAudioTrack] = useState('Original Audio');
  const [sticker, setSticker] = useState('');
  const [privacy, setPrivacy] = useState<'everyone' | 'followers'>('everyone');
  const [filterKey, setFilterKey] = useState('none');
  const [gradientIdx, setGradientIdx] = useState(0);
  const [mediaPreview, setMediaPreview] = useState<string | null>(null);
  const [mediaType, setMediaType] = useState<'image' | 'video'>('image');
  const [users, setUsers] = useState<PublicUser[]>([]);
  const [taggedIds, setTaggedIds] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setKind(initialKind);
  }, [initialKind]);

  useEffect(() => {
    api<{ users: PublicUser[] }>('/api/users')
      .then((res) => setUsers(res.users))
      .catch(() => {});
  }, []);

  async function handleFile(file?: File) {
    if (!file) return;
    try {
      const dataUrl = await readFileAsDataUrl(file);
      setMediaPreview(dataUrl);
      setMediaType(file.type.startsWith('video/') ? 'video' : 'image');
    } catch {
      onToast('Could not read file');
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      let mediaUrl = '';
      if (mediaPreview) {
        if (mediaPreview.startsWith('data:')) {
          const up = await uploadDataUrl(mediaPreview);
          mediaUrl = up.url;
        } else {
          mediaUrl = mediaPreview;
        }
      }

      if (kind === 'post') {
        await api('/api/posts', {
          method: 'POST',
          body: JSON.stringify({
            caption,
            mediaUrl,
            mediaType: mediaUrl ? mediaType : 'none',
            filter: filterKey,
            location,
            taggedUserIds: taggedIds,
          }),
        });
        onToast('Post published to your feed');
      } else if (kind === 'story') {
        await api('/api/stories', {
          method: 'POST',
          body: JSON.stringify({
            mediaUrl,
            mediaType: mediaUrl ? mediaType : 'text',
            overlayText: caption,
            sticker,
            filter: filterKey,
            privacy,
            bgGradient: STORY_GRADIENTS[gradientIdx],
          }),
        });
        onToast('Story shared (expires in 24h)');
      } else {
        if (!mediaUrl) {
          onToast('Please upload a photo or video for your reel.');
          setSubmitting(false);
          return;
        }
        await api('/api/reels', {
          method: 'POST',
          body: JSON.stringify({
            caption,
            mediaUrl,
            mediaType,
            audioTrack,
            filter: filterKey,
          }),
        });
        onToast('Reel published');
      }

      setCaption('');
      setLocation('');
      setSticker('');
      setMediaPreview(null);
      setTaggedIds([]);
      onCreated(kind);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Publish failed');
    } finally {
      setSubmitting(false);
    }
  }

  const filterCss = FILTER_STYLES[filterKey]?.css || 'none';

  return (
    <form onSubmit={handleSubmit} className="max-w-2xl mx-auto space-y-6 pb-8">
      <div className="flex items-center justify-between gap-4">
        <h2 className="font-display text-xl font-bold tracking-tight">Create</h2>
        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-[#11151E]">
          {([
            ['post', 'Post', Image],
            ['story', 'Story (24h)', Sparkles],
            ['reel', 'Reel', Film],
          ] as const).map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              onClick={() => setKind(key)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                kind === key
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Media Drop / Preview */}
      <div
        className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-[#11151E] overflow-hidden"
        style={kind === 'story' && !mediaPreview ? { background: STORY_GRADIENTS[gradientIdx] } : undefined}
      >
        <input
          ref={fileRef}
          type="file"
          accept="image/*,video/*"
          className="hidden"
          onChange={(e) => handleFile(e.target.files?.[0])}
        />
        {mediaPreview ? (
          <div className="relative bg-slate-950 max-h-[420px] overflow-hidden flex items-center justify-center">
            {mediaType === 'video' ? (
              <video src={mediaPreview} controls className="max-h-[420px] w-full object-contain" style={{ filter: filterCss }} />
            ) : (
              <img src={mediaPreview} alt="Upload preview" className="max-h-[420px] w-full object-cover" style={{ filter: filterCss }} />
            )}
            <button
              type="button"
              onClick={() => setMediaPreview(null)}
              className="absolute top-3 right-3 px-3 py-1.5 rounded-lg bg-black/65 text-white text-xs font-semibold cursor-pointer"
            >
              Remove
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className={`w-full py-14 flex flex-col items-center justify-center gap-2.5 cursor-pointer ${
              kind === 'story' ? 'text-white' : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <Upload className="w-7 h-7" />
            <span className="text-sm font-semibold">Upload photo or video</span>
            <span className="text-xs opacity-75">
              {kind === 'story' ? 'Or leave empty to publish a text story' : 'JPG, PNG, WebP, MP4 or WebM (up to 25 MB)'}
            </span>
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
        {Object.entries(FILTER_STYLES).map(([k, v]) => (
          <button
            key={k}
            type="button"
            onClick={() => setFilterKey(k)}
            className={`px-3.5 py-1.5 rounded-xl border text-xs font-semibold whitespace-nowrap cursor-pointer ${
              filterKey === k
                ? 'border-blue-500 bg-blue-500/10 text-blue-600 dark:text-blue-400'
                : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11151E] text-slate-600 dark:text-slate-400'
            }`}
          >
            {v.label}
          </button>
        ))}
      </div>

      {/* Story Gradient Picker */}
      {kind === 'story' && !mediaPreview && (
        <div className="flex items-center gap-2.5">
          <span className="text-xs text-slate-500">Backdrop:</span>
          {STORY_GRADIENTS.map((g, i) => (
            <button
              key={g}
              type="button"
              onClick={() => setGradientIdx(i)}
              className={`w-8 h-8 rounded-full border-2 cursor-pointer ${gradientIdx === i ? 'border-white ring-2 ring-blue-500' : 'border-transparent'}`}
              style={{ background: g }}
              aria-label={`Gradient ${i + 1}`}
            />
          ))}
        </div>
      )}

      {/* Fields */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11151E] p-5 space-y-4">
        <div>
          <label className="text-xs font-medium text-slate-500">
            {kind === 'story' ? 'Overlay text' : 'Caption (add #hashtags)'}
          </label>
          <textarea
            rows={3}
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            placeholder={
              kind === 'story'
                ? 'What is happening right now?'
                : 'Write a caption with #hashtags...'
            }
            className="mt-1.5 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#090B10] px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        {kind === 'post' && (
          <>
            <div>
              <label className="text-xs font-medium text-slate-500">Location (optional)</label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Tokyo, Japan"
                className="mt-1.5 w-full h-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#090B10] px-3.5 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-slate-500">Tag friends</label>
              <div className="flex flex-wrap gap-2 mt-1.5">
                {users.slice(0, 6).map((u) => {
                  const picked = taggedIds.includes(u.id);
                  return (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() =>
                        setTaggedIds((prev) =>
                          picked ? prev.filter((id) => id !== u.id) : [...prev, u.id],
                        )
                      }
                      className={`px-3 py-1 rounded-lg border text-xs font-medium cursor-pointer ${
                        picked
                          ? 'border-blue-500 bg-blue-500/10 text-blue-600 dark:text-blue-400'
                          : 'border-slate-200 dark:border-slate-800 text-slate-500'
                      }`}
                    >
                      @{u.username}
                    </button>
                  );
                })}
              </div>
            </div>
          </>
        )}

        {kind === 'story' && (
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-slate-500">Sticker label</label>
              <input
                type="text"
                value={sticker}
                onChange={(e) => setSticker(e.target.value)}
                placeholder="e.g. Lisbon · 24°C"
                className="mt-1.5 w-full h-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#090B10] px-3.5 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-slate-500">Story privacy</label>
              <select
                value={privacy}
                onChange={(e) => setPrivacy(e.target.value as 'everyone' | 'followers')}
                className="mt-1.5 w-full h-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#090B10] px-3 text-sm"
              >
                <option value="everyone">Everyone</option>
                <option value="followers">Followers only</option>
              </select>
            </div>
          </div>
        )}

        {kind === 'reel' && (
          <div>
            <label className="text-xs font-medium text-slate-500">Audio / Music Track</label>
            <input
              type="text"
              value={audioTrack}
              onChange={(e) => setAudioTrack(e.target.value)}
              placeholder="Original Audio"
              className="mt-1.5 w-full h-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#090B10] px-3.5 text-sm"
            />
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="w-full h-11 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
        >
          {submitting ? 'Publishing...' : kind === 'post' ? 'Publish Post' : kind === 'story' ? 'Share 24h Story' : 'Publish Reel'}
        </button>
      </div>
    </form>
  );
}

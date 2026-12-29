import type { LanguageCode } from '../types';

const TOKEN_KEY = 'connectx_session_token';

export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // ignore storage errors
  }
}

export async function api<T = Record<string, unknown>>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(path, {
    ...options,
    headers,
    credentials: 'include',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error((data as { error?: string }).error || `Request failed (${res.status})`);
    (err as Error & { status?: number; payload?: unknown }).status = res.status;
    (err as Error & { status?: number; payload?: unknown }).payload = data;
    throw err;
  }
  return data as T;
}

export async function uploadDataUrl(dataUrl: string): Promise<{ url: string; mediaType: 'image' | 'video' | 'audio' }> {
  return api('/api/upload', {
    method: 'POST',
    body: JSON.stringify({ dataUrl }),
  });
}

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read file'));
    reader.readAsDataURL(file);
  });
}

export function createWebSocketUrl(token: string): string {
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws?token=${encodeURIComponent(token)}`;
}

export function timeAgo(iso: string): string {
  const diff = Math.max(0, Date.now() - new Date(iso).getTime());
  const sec = Math.floor(diff / 1000);
  if (sec < 45) return 'now';
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h`;
  const day = Math.floor(hr / 24);
  if (day < 7) return `${day}d`;
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function formatExactDate(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatCompact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

export const FILTER_STYLES: Record<string, { label: string; css: string }> = {
  none: { label: 'Original', css: 'none' },
  warm: { label: 'Golden', css: 'contrast(1.06) saturate(1.18) sepia(0.16)' },
  cool: { label: 'Arctic', css: 'contrast(1.08) saturate(0.9) hue-rotate(8deg)' },
  mono: { label: 'Noir', css: 'grayscale(1) contrast(1.15)' },
  fade: { label: 'Film', css: 'contrast(0.92) brightness(1.06) saturate(0.85)' },
  vivid: { label: 'Vivid', css: 'contrast(1.12) saturate(1.35)' },
};

export const I18N: Record<
  LanguageCode,
  {
    home: string;
    explore: string;
    create: string;
    reels: string;
    profile: string;
    messages: string;
    notifications: string;
    camera: string;
    live: string;
    settings: string;
    admin: string;
    forYou: string;
    following: string;
    trending: string;
    profileViews: string;
  }
> = {
  en: {
    home: 'Home',
    explore: 'Explore',
    create: 'Create',
    reels: 'Reels',
    profile: 'Profile',
    messages: 'Messages',
    notifications: 'Notifications',
    camera: 'Snap Camera',
    live: 'Live',
    settings: 'Settings',
    admin: 'Admin',
    forYou: 'For You',
    following: 'Following',
    trending: 'Trending',
    profileViews: 'Profile Picture Views',
  },
  es: {
    home: 'Inicio',
    explore: 'Explorar',
    create: 'Crear',
    reels: 'Reels',
    profile: 'Perfil',
    messages: 'Mensajes',
    notifications: 'Alertas',
    camera: 'Cámara Snap',
    live: 'En Vivo',
    settings: 'Ajustes',
    admin: 'Admin',
    forYou: 'Para Ti',
    following: 'Siguiendo',
    trending: 'Tendencias',
    profileViews: 'Vistas de Foto de Perfil',
  },
  hi: {
    home: 'होम',
    explore: 'एक्सप्लोर',
    create: 'बनाएँ',
    reels: 'रील्स',
    profile: 'प्रोफ़ाइल',
    messages: 'संदेश',
    notifications: 'सूचनाएँ',
    camera: 'स्नैप कैमरा',
    live: 'लाइव',
    settings: 'सेटिंग्स',
    admin: 'एडमिन',
    forYou: 'आपके लिए',
    following: 'फ़ॉलोइंग',
    trending: 'ट्रेंडिंग',
    profileViews: 'प्रोफ़ाइल फोटो व्यूज़',
  },
  fr: {
    home: 'Accueil',
    explore: 'Explorer',
    create: 'Créer',
    reels: 'Reels',
    profile: 'Profil',
    messages: 'Messages',
    notifications: 'Alertes',
    camera: 'Caméra Snap',
    live: 'En direct',
    settings: 'Paramètres',
    admin: 'Admin',
    forYou: 'Pour Vous',
    following: 'Abonnements',
    trending: 'Tendances',
    profileViews: 'Vues de Photo de Profil',
  },
};

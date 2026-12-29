import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export interface StoredUser {
  id: string;
  username: string;
  displayName: string;
  email?: string;
  phone?: string;
  emailVerified: boolean;
  phoneVerified: boolean;
  passwordHash: string;
  passwordSalt: string;
  bio: string;
  website: string;
  avatarUrl: string;
  avatarColor: string;
  coverUrl: string;
  isPrivate: boolean;
  isVerified: boolean;
  role: 'user' | 'admin';
  trackProfileViews: boolean;
  notifyProfileViews: boolean;
  profileViewCooldownMinutes: number;
  messagePrivacy: 'everyone' | 'followers' | 'nobody';
  storyPrivacy: 'everyone' | 'followers';
  twoFactorEnabled: boolean;
  blockedIds: string[];
  mutedIds: string[];
  restrictedIds: string[];
  followerIds: string[];
  followingIds: string[];
  savedPostIds: string[];
  savedReelIds: string[];
  collections: { id: string; name: string; postIds: string[] }[];
  language: 'en' | 'es' | 'hi' | 'fr';
  suspended: boolean;
  createdAt: string;
}

export interface StoredSession {
  tokenHash: string;
  userId: string;
  createdAt: string;
  expiresAt: string;
}

export interface StoredOtp {
  id: string;
  target: string; // email or phone or userId
  purpose: 'verify_email' | 'verify_phone' | 'reset_password' | '2fa';
  code: string;
  expiresAt: string;
  used: boolean;
}

export interface StoredComment {
  id: string;
  authorId: string;
  text: string;
  createdAt: string;
}

export interface StoredPost {
  id: string;
  authorId: string;
  caption: string;
  mediaUrl: string;
  mediaType: 'image' | 'video' | 'none';
  filter?: string;
  hashtags: string[];
  taggedUserIds: string[];
  location?: string;
  likes: string[];
  comments: StoredComment[];
  sharesCount: number;
  isTrending?: boolean;
  createdAt: string;
}

export interface StoredReel {
  id: string;
  authorId: string;
  caption: string;
  mediaUrl: string;
  mediaType: 'image' | 'video';
  filter?: string;
  audioTrack: string;
  hashtags: string[];
  likes: string[];
  comments: StoredComment[];
  viewsCount: number;
  sharesCount: number;
  createdAt: string;
}

export interface StoredStory {
  id: string;
  authorId: string;
  mediaUrl: string;
  mediaType: 'image' | 'video' | 'text';
  bgGradient?: string;
  overlayText?: string;
  sticker?: string;
  filter?: string;
  privacy: 'everyone' | 'followers';
  viewerIds: string[];
  reactions: { userId: string; emoji: string; createdAt: string }[];
  replies: { id: string; userId: string; text: string; createdAt: string }[];
  createdAt: string;
  expiresAt: string;
}

export interface StoredSnap {
  id: string;
  senderId: string;
  recipientId: string;
  mediaUrl: string;
  mediaType: 'image' | 'video';
  filter?: string;
  caption?: string;
  durationSec: number;
  viewedAt?: string;
  screenshotAlerted?: boolean;
  createdAt: string;
}

export interface StoredStreak {
  pairKey: string;
  userA: string;
  userB: string;
  count: number;
  lastSnapAt: string;
}

export interface StoredConversation {
  id: string;
  isGroup: boolean;
  name?: string;
  participantIds: string[];
  disappearingSec: number;
  createdAt: string;
  updatedAt: string;
}

export interface StoredMessage {
  id: string;
  conversationId: string;
  senderId: string;
  text: string;
  mediaUrl?: string;
  mediaType?: 'image' | 'video' | 'audio';
  replyToId?: string;
  reactions: { userId: string; emoji: string }[];
  deliveredTo: string[];
  seenBy: string[];
  disappearingSec?: number;
  expiresAt?: string;
  deletedForAll?: boolean;
  createdAt: string;
}

export interface StoredProfilePictureView {
  id: string;
  ownerId: string;
  viewerId: string;
  viewedAt: string;
}

export interface StoredNotification {
  id: string;
  recipientId: string;
  actorId?: string;
  type:
    | 'like'
    | 'comment'
    | 'follow'
    | 'message'
    | 'story_reaction'
    | 'profile_view'
    | 'snap'
    | 'screenshot'
    | 'live'
    | 'system';
  targetId?: string;
  text: string;
  read: boolean;
  createdAt: string;
}

export interface StoredLiveStream {
  id: string;
  hostId: string;
  title: string;
  category: string;
  isActive: boolean;
  viewerIds: string[];
  coverUrl: string;
  chat: { id: string; userId: string; username: string; text: string; createdAt: string }[];
  startedAt: string;
}

export interface StoredReport {
  id: string;
  reporterId: string;
  targetType: 'user' | 'post' | 'message';
  targetId: string;
  reason: string;
  status: 'open' | 'resolved' | 'dismissed';
  createdAt: string;
}

export interface StoredVerificationRequest {
  id: string;
  userId: string;
  category: string;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
}

export interface StoredAuditLog {
  id: string;
  actorId: string;
  actorName: string;
  action: string;
  detail: string;
  createdAt: string;
}

export interface ConnectXDatabase {
  users: StoredUser[];
  sessions: StoredSession[];
  otps: StoredOtp[];
  posts: StoredPost[];
  reels: StoredReel[];
  stories: StoredStory[];
  snaps: StoredSnap[];
  streaks: StoredStreak[];
  conversations: StoredConversation[];
  messages: StoredMessage[];
  profilePictureViews: StoredProfilePictureView[];
  notifications: StoredNotification[];
  liveStreams: StoredLiveStream[];
  reports: StoredReport[];
  verificationRequests: StoredVerificationRequest[];
  auditLogs: StoredAuditLog[];
}

function resolveWritableDir(preferred: string, fallbackName: string): string {
  try {
    if (!fs.existsSync(preferred)) fs.mkdirSync(preferred, { recursive: true });
    fs.accessSync(preferred, fs.constants.W_OK);
    return preferred;
  } catch {
    const fb = path.join('/tmp', 'connectx', fallbackName);
    if (!fs.existsSync(fb)) fs.mkdirSync(fb, { recursive: true });
    return fb;
  }
}

export const DATA_DIR = resolveWritableDir(path.resolve(process.cwd(), 'data'), 'data');
export const DB_PATH = path.join(DATA_DIR, 'connectx.json');
export const UPLOADS_DIR = resolveWritableDir(path.resolve(process.cwd(), 'uploads'), 'uploads');

// Generated high-res media assets
const IMG_TOKYO = '/src/assets/images/connectx_post_tokyo_1798537554882.jpg';
const IMG_COAST = '/src/assets/images/connectx_post_coast_1798537556852.jpg';
const IMG_STUDIO = '/src/assets/images/connectx_post_studio_1798537555220.jpg';
const IMG_URBAN_REEL = '/src/assets/images/connectx_reel_urban_1798537556195.jpg';
const IMG_ALPINE_REEL = '/src/assets/images/connectx_reel_alpine_1798537557198.jpg';
const IMG_COVER = '/src/assets/images/connectx_cover_light_1798537556315.jpg';

export function makeId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(8).toString('hex')}`;
}

export function hashPassword(password: string, existingSalt?: string): { hash: string; salt: string } {
  const salt = existingSalt ?? crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hash, salt };
}

export function verifyPassword(password: string, salt: string, storedHash: string): boolean {
  const { hash } = hashPassword(password, salt);
  const a = Buffer.from(hash, 'hex');
  const b = Buffer.from(storedHash, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function pairKey(a: string, b: string): string {
  return [a, b].sort().join('::');
}

export function extractHashtags(text: string): string[] {
  const matches = text.match(/#[a-zA-Z0-9_]+/g) || [];
  return Array.from(new Set(matches.map((m) => m.slice(1).toLowerCase()))).slice(0, 12);
}

function seedDatabase(): ConnectXDatabase {
  const now = Date.now();
  const iso = (offsetMs = 0) => new Date(now + offsetMs).toISOString();
  const pw = hashPassword('Password123!');

  const uAlex: StoredUser = {
    id: 'usr_alex',
    username: 'alexrivera',
    displayName: 'Alex Rivera',
    email: 'alex@connectx.app',
    phone: '+14155550101',
    emailVerified: true,
    phoneVerified: true,
    passwordHash: pw.hash,
    passwordSalt: pw.salt,
    bio: 'Product designer & photographer. Building visual stories and community tools on ConnectX.',
    website: 'https://connectx.app',
    avatarUrl: '',
    avatarColor: '#2563EB',
    coverUrl: IMG_COVER,
    isPrivate: false,
    isVerified: true,
    role: 'admin',
    trackProfileViews: true,
    notifyProfileViews: true,
    profileViewCooldownMinutes: 30,
    messagePrivacy: 'everyone',
    storyPrivacy: 'everyone',
    twoFactorEnabled: false,
    blockedIds: [],
    mutedIds: [],
    restrictedIds: [],
    followerIds: ['usr_maya', 'usr_liam', 'usr_sofia', 'usr_noah'],
    followingIds: ['usr_maya', 'usr_liam', 'usr_sofia'],
    savedPostIds: ['pst_tokyo'],
    savedReelIds: ['rel_alpine'],
    collections: [{ id: 'col_inspo', name: 'Visual Inspo', postIds: ['pst_tokyo'] }],
    language: 'en',
    suspended: false,
    createdAt: iso(-90 * 86400000),
  };

  const uMaya: StoredUser = {
    id: 'usr_maya',
    username: 'mayalin',
    displayName: 'Maya Lin',
    email: 'maya@connectx.app',
    phone: '+14155550102',
    emailVerified: true,
    phoneVerified: true,
    passwordHash: pw.hash,
    passwordSalt: pw.salt,
    bio: 'Street & travel photography. Chasing twilight reflections between Tokyo and Lisbon.',
    website: 'https://mayalin.studio',
    avatarUrl: IMG_TOKYO,
    avatarColor: '#0EA5E9',
    coverUrl: IMG_COAST,
    isPrivate: false,
    isVerified: true,
    role: 'user',
    trackProfileViews: true,
    notifyProfileViews: true,
    profileViewCooldownMinutes: 15,
    messagePrivacy: 'everyone',
    storyPrivacy: 'everyone',
    twoFactorEnabled: false,
    blockedIds: [],
    mutedIds: [],
    restrictedIds: [],
    followerIds: ['usr_alex', 'usr_liam', 'usr_sofia', 'usr_noah'],
    followingIds: ['usr_alex', 'usr_sofia', 'usr_noah'],
    savedPostIds: ['pst_coast'],
    savedReelIds: ['rel_urban'],
    collections: [{ id: 'col_travel', name: 'Trips', postIds: ['pst_coast'] }],
    language: 'en',
    suspended: false,
    createdAt: iso(-72 * 86400000),
  };

  const uLiam: StoredUser = {
    id: 'usr_liam',
    username: 'liamc',
    displayName: 'Liam Carter',
    email: 'liam@connectx.app',
    phone: '+14155550103',
    emailVerified: true,
    phoneVerified: false,
    passwordHash: pw.hash,
    passwordSalt: pw.salt,
    bio: 'Skate films, concrete architecture, and dusk edits.',
    website: 'https://liamcarter.film',
    avatarUrl: IMG_URBAN_REEL,
    avatarColor: '#4F46E5',
    coverUrl: IMG_COVER,
    isPrivate: false,
    isVerified: false,
    role: 'user',
    trackProfileViews: true,
    notifyProfileViews: true,
    profileViewCooldownMinutes: 60,
    messagePrivacy: 'everyone',
    storyPrivacy: 'everyone',
    twoFactorEnabled: false,
    blockedIds: [],
    mutedIds: [],
    restrictedIds: [],
    followerIds: ['usr_alex', 'usr_maya'],
    followingIds: ['usr_alex', 'usr_maya', 'usr_noah'],
    savedPostIds: [],
    savedReelIds: [],
    collections: [],
    language: 'en',
    suspended: false,
    createdAt: iso(-60 * 86400000),
  };

  const uSofia: StoredUser = {
    id: 'usr_sofia',
    username: 'sofiapark',
    displayName: 'Sofia Park',
    email: 'sofia@connectx.app',
    phone: '+14155550104',
    emailVerified: true,
    phoneVerified: true,
    passwordHash: pw.hash,
    passwordSalt: pw.salt,
    bio: 'Industrial designer & analog film collector. Morning light enthusiast.',
    website: '',
    avatarUrl: IMG_STUDIO,
    avatarColor: '#0D9488',
    coverUrl: IMG_STUDIO,
    isPrivate: false,
    isVerified: true,
    role: 'user',
    trackProfileViews: true,
    notifyProfileViews: true,
    profileViewCooldownMinutes: 30,
    messagePrivacy: 'followers',
    storyPrivacy: 'everyone',
    twoFactorEnabled: false,
    blockedIds: [],
    mutedIds: [],
    restrictedIds: [],
    followerIds: ['usr_alex', 'usr_maya', 'usr_noah'],
    followingIds: ['usr_alex', 'usr_maya'],
    savedPostIds: ['pst_studio'],
    savedReelIds: [],
    collections: [],
    language: 'en',
    suspended: false,
    createdAt: iso(-45 * 86400000),
  };

  const uNoah: StoredUser = {
    id: 'usr_noah',
    username: 'noahb',
    displayName: 'Noah Bennett',
    email: 'noah@connectx.app',
    phone: '+14155550105',
    emailVerified: true,
    phoneVerified: false,
    passwordHash: pw.hash,
    passwordSalt: pw.salt,
    bio: 'Alpine trails, early alarms, and wide horizons.',
    website: '',
    avatarUrl: IMG_ALPINE_REEL,
    avatarColor: '#E11D48',
    coverUrl: IMG_ALPINE_REEL,
    isPrivate: false,
    isVerified: false,
    role: 'user',
    trackProfileViews: true,
    notifyProfileViews: true,
    profileViewCooldownMinutes: 30,
    messagePrivacy: 'everyone',
    storyPrivacy: 'everyone',
    twoFactorEnabled: false,
    blockedIds: [],
    mutedIds: [],
    restrictedIds: [],
    followerIds: ['usr_maya', 'usr_liam'],
    followingIds: ['usr_alex', 'usr_maya', 'usr_sofia'],
    savedPostIds: [],
    savedReelIds: [],
    collections: [],
    language: 'en',
    suspended: false,
    createdAt: iso(-28 * 86400000),
  };

  const convDirect: StoredConversation = {
    id: 'cnv_alex_maya',
    isGroup: false,
    participantIds: ['usr_alex', 'usr_maya'],
    disappearingSec: 0,
    createdAt: iso(-5 * 86400000),
    updatedAt: iso(-18 * 60000),
  };

  const convGroup: StoredConversation = {
    id: 'cnv_creators',
    isGroup: true,
    name: 'Weekend Shoot Crew',
    participantIds: ['usr_alex', 'usr_maya', 'usr_liam', 'usr_sofia'],
    disappearingSec: 0,
    createdAt: iso(-4 * 86400000),
    updatedAt: iso(-42 * 60000),
  };

  return {
    users: [uAlex, uMaya, uLiam, uSofia, uNoah],
    sessions: [],
    otps: [],
    posts: [
      {
        id: 'pst_tokyo',
        authorId: 'usr_maya',
        caption: 'Rain just cleared out in Yanaka. Warm lanterns hitting wet asphalt never get old. #tokyo #streetphotography #twilight #connectx',
        mediaUrl: IMG_TOKYO,
        mediaType: 'image',
        filter: 'none',
        hashtags: ['tokyo', 'streetphotography', 'twilight', 'connectx'],
        taggedUserIds: ['usr_alex'],
        location: 'Tokyo, Japan',
        likes: ['usr_alex', 'usr_liam', 'usr_sofia', 'usr_noah'],
        comments: [
          { id: 'cmt_1', authorId: 'usr_alex', text: 'The reflections on the cobblestones are razor sharp.', createdAt: iso(-2 * 3600000) },
          { id: 'cmt_2', authorId: 'usr_sofia', text: 'What lens did you bring for this walk?', createdAt: iso(-1 * 3600000) },
        ],
        sharesCount: 14,
        isTrending: true,
        createdAt: iso(-3 * 3600000),
      },
      {
        id: 'pst_coast',
        authorId: 'usr_alex',
        caption: 'Golden hour from the upper cliff terrace before the boats head in. Taking a quiet weekend offline. #coast #goldenhour #travel',
        mediaUrl: IMG_COAST,
        mediaType: 'image',
        filter: 'none',
        hashtags: ['coast', 'goldenhour', 'travel'],
        taggedUserIds: ['usr_maya'],
        location: 'Santorini, Greece',
        likes: ['usr_maya', 'usr_sofia', 'usr_noah'],
        comments: [
          { id: 'cmt_3', authorId: 'usr_maya', text: 'Saving this spot for next summer!', createdAt: iso(-5 * 3600000) },
        ],
        sharesCount: 9,
        isTrending: true,
        createdAt: iso(-8 * 3600000),
      },
      {
        id: 'pst_studio',
        authorId: 'usr_sofia',
        caption: 'Morning light across the desk before diving into product sketches. Analog camera always stays within reach. #studio #design #minimalism',
        mediaUrl: IMG_STUDIO,
        mediaType: 'image',
        filter: 'none',
        hashtags: ['studio', 'design', 'minimalism'],
        taggedUserIds: [],
        location: 'Copenhagen',
        likes: ['usr_alex', 'usr_maya'],
        comments: [],
        sharesCount: 6,
        isTrending: false,
        createdAt: iso(-22 * 3600000),
      },
    ],
    reels: [
      {
        id: 'rel_urban',
        authorId: 'usr_liam',
        caption: 'Last run at the south plaza right before the lights flipped on. #skate #dusk #reels #city',
        mediaUrl: IMG_URBAN_REEL,
        mediaType: 'image',
        filter: 'none',
        audioTrack: 'Golden Concrete · Instrumental Loop',
        hashtags: ['skate', 'dusk', 'reels', 'city'],
        likes: ['usr_alex', 'usr_maya', 'usr_noah'],
        comments: [
          { id: 'rcmt_1', authorId: 'usr_alex', text: 'That skyline silhouette is Unreal.', createdAt: iso(-3600000) },
        ],
        viewsCount: 4820,
        sharesCount: 38,
        createdAt: iso(-6 * 3600000),
      },
      {
        id: 'rel_alpine',
        authorId: 'usr_noah',
        caption: '4:30 AM wake-up was worth every step for this cloud line. #alpine #hiking #sunrise #nature',
        mediaUrl: IMG_ALPINE_REEL,
        mediaType: 'image',
        filter: 'none',
        audioTrack: 'Morning Ridge · Ambient Synth',
        hashtags: ['alpine', 'hiking', 'sunrise', 'nature'],
        likes: ['usr_alex', 'usr_maya', 'usr_sofia', 'usr_liam'],
        comments: [],
        viewsCount: 9140,
        sharesCount: 72,
        createdAt: iso(-14 * 3600000),
      },
    ],
    stories: [
      {
        id: 'sty_maya',
        authorId: 'usr_maya',
        mediaUrl: IMG_TOKYO,
        mediaType: 'image',
        overlayText: 'Midnight walk in Yanaka',
        sticker: 'Tokyo · 22°C',
        filter: 'none',
        privacy: 'everyone',
        viewerIds: ['usr_alex', 'usr_sofia'],
        reactions: [{ userId: 'usr_alex', emoji: '🔥', createdAt: iso(-2 * 3600000) }],
        replies: [],
        createdAt: iso(-4 * 3600000),
        expiresAt: iso(20 * 3600000),
      },
      {
        id: 'sty_liam',
        authorId: 'usr_liam',
        mediaUrl: IMG_URBAN_REEL,
        mediaType: 'image',
        overlayText: 'South plaza golden hour',
        sticker: 'Live edit soon',
        filter: 'warm',
        privacy: 'everyone',
        viewerIds: ['usr_alex'],
        reactions: [],
        replies: [],
        createdAt: iso(-3 * 3600000),
        expiresAt: iso(21 * 3600000),
      },
      {
        id: 'sty_noah',
        authorId: 'usr_noah',
        mediaUrl: IMG_ALPINE_REEL,
        mediaType: 'image',
        overlayText: 'Above the clouds today',
        sticker: '3,120m',
        filter: 'none',
        privacy: 'everyone',
        viewerIds: [],
        reactions: [],
        replies: [],
        createdAt: iso(-1 * 3600000),
        expiresAt: iso(23 * 3600000),
      },
    ],
    snaps: [
      {
        id: 'snp_1',
        senderId: 'usr_maya',
        recipientId: 'usr_alex',
        mediaUrl: IMG_COAST,
        mediaType: 'image',
        filter: 'warm',
        caption: 'Wish you were seeing this view live!',
        durationSec: 6,
        createdAt: iso(-25 * 60000),
      },
    ],
    streaks: [
      {
        pairKey: pairKey('usr_alex', 'usr_maya'),
        userA: 'usr_alex',
        userB: 'usr_maya',
        count: 14,
        lastSnapAt: iso(-25 * 60000),
      },
      {
        pairKey: pairKey('usr_alex', 'usr_liam'),
        userA: 'usr_alex',
        userB: 'usr_liam',
        count: 6,
        lastSnapAt: iso(-14 * 3600000),
      },
    ],
    conversations: [convDirect, convGroup],
    messages: [
      {
        id: 'msg_1',
        conversationId: convDirect.id,
        senderId: 'usr_maya',
        text: 'Hey Alex! Loved the golden hour cliff frame you posted earlier.',
        reactions: [{ userId: 'usr_alex', emoji: '🙏' }],
        deliveredTo: ['usr_alex', 'usr_maya'],
        seenBy: ['usr_alex', 'usr_maya'],
        createdAt: iso(-55 * 60000),
      },
      {
        id: 'msg_2',
        conversationId: convDirect.id,
        senderId: 'usr_alex',
        text: 'Thanks Maya! Your rain reflections in Tokyo are next level. Ready for Saturday shoot?',
        reactions: [],
        deliveredTo: ['usr_alex', 'usr_maya'],
        seenBy: ['usr_alex', 'usr_maya'],
        createdAt: iso(-30 * 60000),
      },
      {
        id: 'msg_3',
        conversationId: convDirect.id,
        senderId: 'usr_maya',
        text: 'Definitely — bringing the 35mm and sending the location pin in a bit.',
        reactions: [],
        deliveredTo: ['usr_alex', 'usr_maya'],
        seenBy: ['usr_maya'],
        createdAt: iso(-18 * 60000),
      },
      {
        id: 'msg_4',
        conversationId: convGroup.id,
        senderId: 'usr_liam',
        text: 'Plaza lighting peaks around 6:40 PM this week.',
        reactions: [{ userId: 'usr_sofia', emoji: '👍' }],
        deliveredTo: ['usr_alex', 'usr_maya', 'usr_liam', 'usr_sofia'],
        seenBy: ['usr_alex', 'usr_liam'],
        createdAt: iso(-42 * 60000),
      },
    ],
    profilePictureViews: [
      {
        id: 'ppv_1',
        ownerId: 'usr_alex',
        viewerId: 'usr_maya',
        viewedAt: iso(-12 * 60000),
      },
      {
        id: 'ppv_2',
        ownerId: 'usr_alex',
        viewerId: 'usr_sofia',
        viewedAt: iso(-75 * 60000),
      },
      {
        id: 'ppv_3',
        ownerId: 'usr_alex',
        viewerId: 'usr_liam',
        viewedAt: iso(-4 * 3600000),
      },
      {
        id: 'ppv_4',
        ownerId: 'usr_maya',
        viewerId: 'usr_alex',
        viewedAt: iso(-2 * 3600000),
      },
    ],
    notifications: [
      {
        id: 'ntf_1',
        recipientId: 'usr_alex',
        actorId: 'usr_maya',
        type: 'profile_view',
        targetId: 'usr_alex',
        text: 'Maya Lin viewed your profile picture.',
        read: false,
        createdAt: iso(-12 * 60000),
      },
      {
        id: 'ntf_2',
        recipientId: 'usr_alex',
        actorId: 'usr_maya',
        type: 'snap',
        targetId: 'snp_1',
        text: 'Maya Lin sent you a disappearing snap.',
        read: false,
        createdAt: iso(-25 * 60000),
      },
      {
        id: 'ntf_3',
        recipientId: 'usr_alex',
        actorId: 'usr_sofia',
        type: 'profile_view',
        targetId: 'usr_alex',
        text: 'Sofia Park viewed your profile picture.',
        read: true,
        createdAt: iso(-75 * 60000),
      },
      {
        id: 'ntf_4',
        recipientId: 'usr_alex',
        actorId: 'usr_maya',
        type: 'comment',
        targetId: 'pst_coast',
        text: 'Maya Lin commented on your post.',
        read: true,
        createdAt: iso(-5 * 3600000),
      },
    ],
    liveStreams: [
      {
        id: 'liv_studio',
        hostId: 'usr_sofia',
        title: 'Editing Analog Film Scans Live',
        category: 'Photography',
        isActive: true,
        viewerIds: ['usr_maya'],
        coverUrl: IMG_STUDIO,
        chat: [
          {
            id: 'lcht_1',
            userId: 'usr_maya',
            username: 'mayalin',
            text: 'Love the warm shadow contrast on that frame!',
            createdAt: iso(-8 * 60000),
          },
        ],
        startedAt: iso(-20 * 60000),
      },
    ],
    reports: [
      {
        id: 'rpt_demo',
        reporterId: 'usr_noah',
        targetType: 'post',
        targetId: 'pst_studio',
        reason: 'Sample review request (demo moderation queue item)',
        status: 'open',
        createdAt: iso(-12 * 3600000),
      },
    ],
    verificationRequests: [
      {
        id: 'vrf_liam',
        userId: 'usr_liam',
        category: 'Creator / Filmmaker',
        reason: 'Publishing original skate and architecture short films weekly.',
        status: 'pending',
        createdAt: iso(-18 * 3600000),
      },
    ],
    auditLogs: [
      {
        id: 'aud_1',
        actorId: 'usr_alex',
        actorName: 'Alex Rivera',
        action: 'Platform initialized',
        detail: 'ConnectX seed workspace ready with moderation and privacy rules.',
        createdAt: iso(-86400000),
      },
    ],
  };
}

class Database {
  private data: ConnectXDatabase;

  constructor() {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(UPLOADS_DIR)) {
      fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    }
    if (fs.existsSync(DB_PATH)) {
      try {
        const raw = fs.readFileSync(DB_PATH, 'utf8');
        this.data = JSON.parse(raw) as ConnectXDatabase;
      } catch {
        this.data = seedDatabase();
        this.save();
      }
    } else {
      this.data = seedDatabase();
      this.save();
    }
  }

  get state(): ConnectXDatabase {
    return this.data;
  }

  save(): void {
    const tmpPath = `${DB_PATH}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(this.data, null, 2), 'utf8');
    fs.renameSync(tmpPath, DB_PATH);
  }

  logAudit(actor: StoredUser, action: string, detail: string): void {
    this.data.auditLogs.unshift({
      id: makeId('aud'),
      actorId: actor.id,
      actorName: actor.displayName,
      action,
      detail,
      createdAt: new Date().toISOString(),
    });
    if (this.data.auditLogs.length > 200) {
      this.data.auditLogs = this.data.auditLogs.slice(0, 200);
    }
  }
}

export const db = new Database();

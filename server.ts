import 'dotenv/config';
import cookieParser from 'cookie-parser';
import express, { type NextFunction, type Request, type Response } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { WebSocket, WebSocketServer } from 'ws';
import {
  db,
  extractHashtags,
  hashPassword,
  hashToken,
  makeId,
  pairKey,
  UPLOADS_DIR,
  verifyPassword,
  type StoredNotification,
  type StoredUser,
} from './server/db.ts';

interface AuthRequest extends Request {
  user?: StoredUser;
  sessionToken?: string;
}

const PORT = Number(process.env.PORT || 3000);
const SESSION_COOKIE = 'cx_session';
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

const ALLOWED_UPLOAD_MIME = new Map<string, string>([
  ['image/jpeg', 'jpg'],
  ['image/jpg', 'jpg'],
  ['image/png', 'png'],
  ['image/webp', 'webp'],
  ['image/gif', 'gif'],
  ['video/mp4', 'mp4'],
  ['video/webm', 'webm'],
  ['audio/webm', 'webm'],
  ['audio/ogg', 'ogg'],
  ['audio/mpeg', 'mp3'],
  ['audio/mp4', 'm4a'],
]);

// --- Real-time WebSocket connection registry ---
const onlineSockets = new Map<string, Set<WebSocket>>();

function isUserOnline(userId: string): boolean {
  const set = onlineSockets.get(userId);
  return !!set && set.size > 0;
}

function getOnlineUserIds(): string[] {
  return Array.from(onlineSockets.entries())
    .filter(([, set]) => set.size > 0)
    .map(([uid]) => uid);
}

function emitToUser(userId: string, event: string, payload: unknown): void {
  const set = onlineSockets.get(userId);
  if (!set) return;
  const msg = JSON.stringify({ event, payload });
  for (const ws of set) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(msg);
    }
  }
}

function broadcast(event: string, payload: unknown, excludeUserId?: string): void {
  const msg = JSON.stringify({ event, payload });
  for (const [uid, set] of onlineSockets.entries()) {
    if (excludeUserId && uid === excludeUserId) continue;
    for (const ws of set) {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(msg);
      }
    }
  }
}

// --- Serializers ---
function toPublicUser(user: StoredUser, viewer?: StoredUser) {
  const postsCount = db.state.posts.filter((p) => p.authorId === user.id).length;
  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    bio: user.bio,
    website: user.website,
    avatarUrl: user.avatarUrl,
    avatarColor: user.avatarColor,
    coverUrl: user.coverUrl,
    isPrivate: user.isPrivate,
    isVerified: user.isVerified,
    role: user.role,
    followersCount: user.followerIds.length,
    followingCount: user.followingIds.length,
    postsCount,
    isFollowing: viewer ? viewer.followingIds.includes(user.id) : false,
    isBlocked: viewer ? viewer.blockedIds.includes(user.id) : false,
    isMuted: viewer ? viewer.mutedIds.includes(user.id) : false,
    isRestricted: viewer ? viewer.restrictedIds.includes(user.id) : false,
    trackProfileViews: user.trackProfileViews,
    messagePrivacy: user.messagePrivacy,
    storyPrivacy: user.storyPrivacy,
    online: isUserOnline(user.id),
    suspended: user.suspended,
    createdAt: user.createdAt,
  };
}

function toSelfUser(user: StoredUser) {
  const unreadNotifications = db.state.notifications.filter(
    (n) => n.recipientId === user.id && !n.read,
  ).length;
  const userConvIds = new Set(
    db.state.conversations.filter((c) => c.participantIds.includes(user.id)).map((c) => c.id),
  );
  const unreadMessages = db.state.messages.filter(
    (m) =>
      userConvIds.has(m.conversationId) &&
      m.senderId !== user.id &&
      !m.deletedForAll &&
      !m.seenBy.includes(user.id),
  ).length;
  const profilePictureViewsCount = db.state.profilePictureViews.filter(
    (v) => v.ownerId === user.id,
  ).length;

  return {
    ...toPublicUser(user, user),
    email: user.email,
    phone: user.phone,
    emailVerified: user.emailVerified,
    phoneVerified: user.phoneVerified,
    notifyProfileViews: user.notifyProfileViews,
    profileViewCooldownMinutes: user.profileViewCooldownMinutes,
    twoFactorEnabled: user.twoFactorEnabled,
    savedPostIds: user.savedPostIds,
    savedReelIds: user.savedReelIds,
    collections: user.collections,
    blockedIds: user.blockedIds,
    mutedIds: user.mutedIds,
    restrictedIds: user.restrictedIds,
    followerIds: user.followerIds,
    followingIds: user.followingIds,
    language: user.language,
    unreadNotifications,
    unreadMessages,
    profilePictureViewsCount,
  };
}

function findUser(id?: string): StoredUser | undefined {
  if (!id) return undefined;
  return db.state.users.find((u) => u.id === id);
}

function pushNotification(
  recipientId: string,
  type: StoredNotification['type'],
  text: string,
  actorId?: string,
  targetId?: string,
): StoredNotification {
  const ntf: StoredNotification = {
    id: makeId('ntf'),
    recipientId,
    actorId,
    type,
    targetId,
    text,
    read: false,
    createdAt: new Date().toISOString(),
  };
  db.state.notifications.unshift(ntf);
  if (db.state.notifications.length > 500) {
    db.state.notifications = db.state.notifications.slice(0, 500);
  }
  const actor = findUser(actorId);
  emitToUser(recipientId, 'notification:new', {
    ...ntf,
    actor: actor ? toPublicUser(actor) : undefined,
  });
  return ntf;
}

function issueSession(res: Response, userId: string): string {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(rawToken);
  db.state.sessions.push({
    tokenHash,
    userId,
    createdAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + SESSION_TTL_MS).toISOString(),
  });
  db.save();
  res.cookie(SESSION_COOKIE, rawToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: SESSION_TTL_MS,
    path: '/',
  });
  return rawToken;
}

function getUserFromToken(rawToken?: string): StoredUser | undefined {
  if (!rawToken) return undefined;
  const h = hashToken(rawToken);
  const now = Date.now();
  const sess = db.state.sessions.find((s) => s.tokenHash === h);
  if (!sess) return undefined;
  if (new Date(sess.expiresAt).getTime() < now) {
    db.state.sessions = db.state.sessions.filter((s) => s.tokenHash !== h);
    db.save();
    return undefined;
  }
  const user = findUser(sess.userId);
  if (!user || user.suspended) return undefined;
  return user;
}

function extractToken(req: Request): string | undefined {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  const cookieToken = req.cookies?.[SESSION_COOKIE];
  if (typeof cookieToken === 'string' && cookieToken.length > 0) {
    return cookieToken;
  }
  return undefined;
}

function requireAuth(req: AuthRequest, res: Response, next: NextFunction): void {
  const token = extractToken(req);
  const user = getUserFromToken(token);
  if (!user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  req.user = user;
  req.sessionToken = token;
  next();
}

function requireAdmin(req: AuthRequest, res: Response, next: NextFunction): void {
  if (!req.user || req.user.role !== 'admin') {
    res.status(403).json({ error: 'Admin access required' });
    return;
  }
  next();
}

function createOtp(
  target: string,
  purpose: 'verify_email' | 'verify_phone' | 'reset_password' | '2fa',
): string {
  const code = String(crypto.randomInt(100000, 999999));
  db.state.otps = db.state.otps.filter(
    (o) => !(o.target === target && o.purpose === purpose && !o.used),
  );
  db.state.otps.push({
    id: makeId('otp'),
    target,
    purpose,
    code,
    expiresAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
    used: false,
  });
  db.save();
  return code;
}

function consumeOtp(
  target: string,
  purpose: 'verify_email' | 'verify_phone' | 'reset_password' | '2fa',
  code: string,
): boolean {
  const now = Date.now();
  const match = db.state.otps.find(
    (o) =>
      o.target === target &&
      o.purpose === purpose &&
      o.code === code.trim() &&
      !o.used &&
      new Date(o.expiresAt).getTime() > now,
  );
  if (!match) return false;
  match.used = true;
  db.save();
  return true;
}

function cleanExpiredRecords(): void {
  const now = Date.now();
  db.state.stories = db.state.stories.filter((s) => new Date(s.expiresAt).getTime() > now);
  db.state.messages = db.state.messages.filter(
    (m) => !m.expiresAt || new Date(m.expiresAt).getTime() > now,
  );
}

function sanitizePost(p: (typeof db.state.posts)[number], viewer?: StoredUser) {
  const author = findUser(p.authorId);
  return {
    ...p,
    author: author ? toPublicUser(author, viewer) : undefined,
    taggedUsers: p.taggedUserIds
      .map((id) => findUser(id))
      .filter((u): u is StoredUser => Boolean(u))
      .map((u) => toPublicUser(u, viewer)),
    likesCount: p.likes.length,
    likedByMe: viewer ? p.likes.includes(viewer.id) : false,
    savedByMe: viewer ? viewer.savedPostIds.includes(p.id) : false,
    comments: p.comments.map((c) => {
      const ca = findUser(c.authorId);
      return { ...c, author: ca ? toPublicUser(ca, viewer) : undefined };
    }),
  };
}

function sanitizeReel(r: (typeof db.state.reels)[number], viewer?: StoredUser) {
  const author = findUser(r.authorId);
  return {
    ...r,
    author: author ? toPublicUser(author, viewer) : undefined,
    likesCount: r.likes.length,
    likedByMe: viewer ? r.likes.includes(viewer.id) : false,
    savedByMe: viewer ? viewer.savedReelIds.includes(viewer.id) : false,
    comments: r.comments.map((c) => {
      const ca = findUser(c.authorId);
      return { ...c, author: ca ? toPublicUser(ca, viewer) : undefined };
    }),
  };
}

function sanitizeStory(s: (typeof db.state.stories)[number], viewer?: StoredUser) {
  const author = findUser(s.authorId);
  const isOwner = viewer?.id === s.authorId;
  return {
    ...s,
    author: author ? toPublicUser(author, viewer) : undefined,
    viewers: isOwner
      ? s.viewerIds
          .map((id) => findUser(id))
          .filter((u): u is StoredUser => Boolean(u))
          .map((u) => toPublicUser(u, viewer))
      : undefined,
    replies: s.replies.map((rp) => {
      const ru = findUser(rp.userId);
      return { ...rp, user: ru ? toPublicUser(ru, viewer) : undefined };
    }),
    seenByMe: viewer ? s.viewerIds.includes(viewer.id) : false,
  };
}

function sanitizeConversation(c: (typeof db.state.conversations)[number], viewer: StoredUser) {
  const convMsgs = db.state.messages
    .filter((m) => m.conversationId === c.id)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  const lastRaw = convMsgs[0];
  const lastSender = lastRaw ? findUser(lastRaw.senderId) : undefined;
  const unreadCount = convMsgs.filter(
    (m) => m.senderId !== viewer.id && !m.deletedForAll && !m.seenBy.includes(viewer.id),
  ).length;
  return {
    id: c.id,
    isGroup: c.isGroup,
    name: c.name,
    participantIds: c.participantIds,
    participants: c.participantIds
      .map((id) => findUser(id))
      .filter((u): u is StoredUser => Boolean(u))
      .map((u) => toPublicUser(u, viewer)),
    lastMessage: lastRaw
      ? {
          ...lastRaw,
          sender: lastSender ? toPublicUser(lastSender, viewer) : undefined,
          text: lastRaw.deletedForAll ? 'Message deleted' : lastRaw.text,
        }
      : undefined,
    unreadCount,
    disappearingSec: c.disappearingSec,
    updatedAt: c.updatedAt,
  };
}

function canViewProfile(target: StoredUser, viewer?: StoredUser): boolean {
  if (!target.isPrivate) return true;
  if (!viewer) return false;
  if (viewer.id === target.id || viewer.role === 'admin') return true;
  return target.followerIds.includes(viewer.id);
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(cookieParser());
  app.use(express.json({ limit: '30mb' }));

  // Serve uploaded media safely
  app.use(
    '/uploads',
    express.static(UPLOADS_DIR, {
      dotfiles: 'ignore',
      index: false,
      setHeaders: (res) => {
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', 'public, max-age=86400');
      },
    }),
  );

  // --- Health ---
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, onlineUsers: getOnlineUserIds().length });
  });

  // --- Media Upload (Images, Videos, Voice Audio) ---
  app.post('/api/upload', requireAuth, (req: AuthRequest, res) => {
    const { dataUrl } = req.body as { dataUrl?: string };
    if (!dataUrl || typeof dataUrl !== 'string') {
      res.status(400).json({ error: 'Missing dataUrl' });
      return;
    }
    const match = /^data:([a-zA-Z0-9/+.-]+);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
    if (!match) {
      res.status(400).json({ error: 'Invalid base64 media payload' });
      return;
    }
    const mime = match[1].toLowerCase();
    const ext = ALLOWED_UPLOAD_MIME.get(mime);
    if (!ext) {
      res.status(400).json({ error: 'Unsupported media format' });
      return;
    }
    const buf = Buffer.from(match[2], 'base64');
    if (buf.length > 25 * 1024 * 1024) {
      res.status(413).json({ error: 'File exceeds 25 MB limit' });
      return;
    }
    const filename = `${makeId('med')}.${ext}`;
    fs.writeFileSync(path.join(UPLOADS_DIR, filename), buf);
    res.json({
      url: `/uploads/${filename}`,
      mediaType: mime.startsWith('video/') ? 'video' : mime.startsWith('audio/') ? 'audio' : 'image',
    });
  });

  // --- Auth Endpoints ---
  app.post('/api/auth/register', (req, res) => {
    const { username, displayName, email, phone, password } = req.body as {
      username?: string;
      displayName?: string;
      email?: string;
      phone?: string;
      password?: string;
    };

    const cleanUsername = (username || '').trim().toLowerCase().replace(/[^a-z0-9_.]/g, '');
    const cleanEmail = (email || '').trim().toLowerCase();
    const cleanPhone = (phone || '').trim();

    if (!cleanUsername || cleanUsername.length < 3 || cleanUsername.length > 24) {
      res.status(400).json({ error: 'Username must be 3–24 characters (letters, numbers, _, .)' });
      return;
    }
    if (!displayName || displayName.trim().length < 2) {
      res.status(400).json({ error: 'Display name is required' });
      return;
    }
    if (!cleanEmail && !cleanPhone) {
      res.status(400).json({ error: 'Email or phone number is required' });
      return;
    }
    if (!password || password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters' });
      return;
    }
    if (db.state.users.some((u) => u.username === cleanUsername)) {
      res.status(409).json({ error: 'Username is already taken' });
      return;
    }
    if (cleanEmail && db.state.users.some((u) => u.email === cleanEmail)) {
      res.status(409).json({ error: 'Email is already registered' });
      return;
    }
    if (cleanPhone && db.state.users.some((u) => u.phone === cleanPhone)) {
      res.status(409).json({ error: 'Phone number is already registered' });
      return;
    }

    const palette = ['#2563EB', '#0EA5E9', '#4F46E5', '#0D9488', '#E11D48', '#D97706'];
    const { hash, salt } = hashPassword(password);
    const newUser: StoredUser = {
      id: makeId('usr'),
      username: cleanUsername,
      displayName: displayName.trim().slice(0, 50),
      email: cleanEmail || undefined,
      phone: cleanPhone || undefined,
      emailVerified: false,
      phoneVerified: false,
      passwordHash: hash,
      passwordSalt: salt,
      bio: 'New on ConnectX.',
      website: '',
      avatarUrl: '',
      avatarColor: palette[crypto.randomInt(0, palette.length)],
      coverUrl: '/src/assets/images/connectx_cover_light_1798537556315.jpg',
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
      followerIds: [],
      followingIds: ['usr_maya', 'usr_alex'],
      savedPostIds: [],
      savedReelIds: [],
      collections: [],
      language: 'en',
      suspended: false,
      createdAt: new Date().toISOString(),
    };
    // Auto-follow Maya & Alex so the new user sees a lively feed immediately
    const maya = findUser('usr_maya');
    if (maya && !maya.followerIds.includes(newUser.id)) maya.followerIds.push(newUser.id);
    const alex = findUser('usr_alex');
    if (alex && !alex.followerIds.includes(newUser.id)) alex.followerIds.push(newUser.id);

    db.state.users.push(newUser);
    db.logAudit(newUser, 'Account registered', `@${newUser.username} joined ConnectX`);
    const target = cleanEmail || cleanPhone;
    const purpose = cleanEmail ? 'verify_email' : 'verify_phone';
    const otpCode = createOtp(target, purpose);
    const token = issueSession(res, newUser.id);

    res.status(201).json({
      token,
      user: toSelfUser(newUser),
      verificationOtp: otpCode, // Returned for immediate in-app verification preview (no SMTP/SMS server configured)
      verificationTarget: target,
      verificationPurpose: purpose,
    });
  });

  app.post('/api/auth/login', (req, res) => {
    const { identifier, password, otpCode } = req.body as {
      identifier?: string;
      password?: string;
      otpCode?: string;
    };
    const key = (identifier || '').trim().toLowerCase();
    if (!key || !password) {
      res.status(400).json({ error: 'Credentials are required' });
      return;
    }
    const user = db.state.users.find(
      (u) => u.email === key || u.phone === identifier?.trim() || u.username === key,
    );
    if (!user || !verifyPassword(password, user.passwordSalt, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid credentials' });
      return;
    }
    if (user.suspended) {
      res.status(403).json({ error: 'This account has been suspended by an administrator.' });
      return;
    }
    if (user.twoFactorEnabled) {
      if (!otpCode) {
        const code = createOtp(user.id, '2fa');
        res.status(202).json({
          requiresTwoFactor: true,
          message: 'Enter the 6-digit verification code to finish signing in.',
          devOtpCode: code,
        });
        return;
      }
      if (!consumeOtp(user.id, '2fa', otpCode)) {
        res.status(401).json({ error: 'Invalid or expired verification code' });
        return;
      }
    }
    const token = issueSession(res, user.id);
    res.json({ token, user: toSelfUser(user) });
  });

  app.post('/api/auth/logout', (req: AuthRequest, res) => {
    const token = extractToken(req);
    if (token) {
      const h = hashToken(token);
      db.state.sessions = db.state.sessions.filter((s) => s.tokenHash !== h);
      db.save();
    }
    res.clearCookie(SESSION_COOKIE, { path: '/' });
    res.json({ ok: true });
  });

  app.post('/api/auth/otp/request', (req, res) => {
    const { target, purpose } = req.body as {
      target?: string;
      purpose?: 'verify_email' | 'verify_phone' | 'reset_password';
    };
    const clean = (target || '').trim().toLowerCase();
    if (!clean || !purpose) {
      res.status(400).json({ error: 'Target and purpose required' });
      return;
    }
    if (purpose === 'reset_password') {
      const user = db.state.users.find(
        (u) => u.email === clean || u.phone === target?.trim() || u.username === clean,
      );
      if (!user) {
        res.status(404).json({ error: 'No account matches that email, phone, or username' });
        return;
      }
      const code = createOtp(user.id, 'reset_password');
      res.json({ ok: true, devOtpCode: code, message: 'Password reset code generated.' });
      return;
    }
    const code = createOtp(clean, purpose);
    res.json({ ok: true, devOtpCode: code, message: 'Verification code generated.' });
  });

  app.post('/api/auth/otp/verify', (req, res) => {
    const { target, purpose, code } = req.body as {
      target?: string;
      purpose?: 'verify_email' | 'verify_phone';
      code?: string;
    };
    const clean = (target || '').trim().toLowerCase();
    if (!clean || !purpose || !code) {
      res.status(400).json({ error: 'Target, purpose, and code required' });
      return;
    }
    const ok = consumeOtp(clean, purpose, code);
    if (!ok) {
      res.status(400).json({ error: 'Invalid or expired code' });
      return;
    }
    const user = db.state.users.find((u) => u.email === clean || u.phone === target?.trim());
    if (user) {
      if (purpose === 'verify_email') user.emailVerified = true;
      if (purpose === 'verify_phone') user.phoneVerified = true;
      db.save();
    }
    res.json({ ok: true, user: user ? toSelfUser(user) : undefined });
  });

  app.post('/api/auth/reset-password', (req, res) => {
    const { identifier, code, newPassword } = req.body as {
      identifier?: string;
      code?: string;
      newPassword?: string;
    };
    const key = (identifier || '').trim().toLowerCase();
    if (!key || !code || !newPassword || newPassword.length < 6) {
      res.status(400).json({ error: 'Identifier, code, and 6+ char password are required' });
      return;
    }
    const user = db.state.users.find(
      (u) => u.email === key || u.phone === identifier?.trim() || u.username === key,
    );
    if (!user || !consumeOtp(user.id, 'reset_password', code)) {
      res.status(400).json({ error: 'Invalid or expired reset code' });
      return;
    }
    const { hash, salt } = hashPassword(newPassword);
    user.passwordHash = hash;
    user.passwordSalt = salt;
    db.state.sessions = db.state.sessions.filter((s) => s.userId !== user.id);
    db.save();
    res.json({ ok: true, message: 'Password updated. You can sign in now.' });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthRequest, res) => {
    res.json({ user: toSelfUser(req.user!) });
  });

  // --- Profile, Privacy & Account Deletion ---
  app.patch('/api/me', requireAuth, (req: AuthRequest, res) => {
    const user = req.user!;
    const { displayName, username, bio, website, avatarUrl, coverUrl, language } = req.body as Partial<StoredUser>;
    if (typeof username === 'string') {
      const clean = username.trim().toLowerCase().replace(/[^a-z0-9_.]/g, '');
      if (clean.length < 3 || clean.length > 24) {
        res.status(400).json({ error: 'Username must be 3–24 characters' });
        return;
      }
      if (clean !== user.username && db.state.users.some((u) => u.username === clean)) {
        res.status(409).json({ error: 'Username already taken' });
        return;
      }
      user.username = clean;
    }
    if (typeof displayName === 'string' && displayName.trim().length >= 1) {
      user.displayName = displayName.trim().slice(0, 50);
    }
    if (typeof bio === 'string') user.bio = bio.slice(0, 220);
    if (typeof website === 'string') user.website = website.trim().slice(0, 120);
    if (typeof avatarUrl === 'string') user.avatarUrl = avatarUrl.slice(0, 400);
    if (typeof coverUrl === 'string') user.coverUrl = coverUrl.slice(0, 400);
    if (language && ['en', 'es', 'hi', 'fr'].includes(language)) user.language = language;
    db.save();
    res.json({ user: toSelfUser(user) });
  });

  app.patch('/api/me/privacy', requireAuth, (req: AuthRequest, res) => {
    const user = req.user!;
    const {
      isPrivate,
      trackProfileViews,
      notifyProfileViews,
      profileViewCooldownMinutes,
      messagePrivacy,
      storyPrivacy,
      twoFactorEnabled,
    } = req.body as Partial<StoredUser>;

    if (typeof isPrivate === 'boolean') user.isPrivate = isPrivate;
    if (typeof trackProfileViews === 'boolean') user.trackProfileViews = trackProfileViews;
    if (typeof notifyProfileViews === 'boolean') user.notifyProfileViews = notifyProfileViews;
    if (typeof profileViewCooldownMinutes === 'number') {
      user.profileViewCooldownMinutes = Math.max(0, Math.min(1440, Math.round(profileViewCooldownMinutes)));
    }
    if (messagePrivacy && ['everyone', 'followers', 'nobody'].includes(messagePrivacy)) {
      user.messagePrivacy = messagePrivacy;
    }
    if (storyPrivacy && ['everyone', 'followers'].includes(storyPrivacy)) {
      user.storyPrivacy = storyPrivacy;
    }
    if (typeof twoFactorEnabled === 'boolean') user.twoFactorEnabled = twoFactorEnabled;
    db.save();
    res.json({ user: toSelfUser(user) });
  });

  app.delete('/api/me', requireAuth, (req: AuthRequest, res) => {
    const uid = req.user!.id;
    db.state.users = db.state.users.filter((u) => u.id !== uid);
    db.state.users.forEach((u) => {
      u.followerIds = u.followerIds.filter((id) => id !== uid);
      u.followingIds = u.followingIds.filter((id) => id !== uid);
      u.blockedIds = u.blockedIds.filter((id) => id !== uid);
      u.mutedIds = u.mutedIds.filter((id) => id !== uid);
      u.restrictedIds = u.restrictedIds.filter((id) => id !== uid);
    });
    db.state.sessions = db.state.sessions.filter((s) => s.userId !== uid);
    db.state.posts = db.state.posts.filter((p) => p.authorId !== uid);
    db.state.reels = db.state.reels.filter((r) => r.authorId !== uid);
    db.state.stories = db.state.stories.filter((s) => s.authorId !== uid);
    db.state.profilePictureViews = db.state.profilePictureViews.filter(
      (v) => v.ownerId !== uid && v.viewerId !== uid,
    );
    db.state.notifications = db.state.notifications.filter(
      (n) => n.recipientId !== uid && n.actorId !== uid,
    );
    db.save();
    res.clearCookie(SESSION_COOKIE, { path: '/' });
    res.json({ ok: true });
  });

  // --- Users Directory & Relations ---
  app.get('/api/users', requireAuth, (req: AuthRequest, res) => {
    const viewer = req.user!;
    const q = String(req.query.q || '').trim().toLowerCase();
    const list = db.state.users
      .filter((u) => !u.suspended)
      .filter((u) => !viewer.blockedIds.includes(u.id))
      .filter(
        (u) =>
          !q ||
          u.username.toLowerCase().includes(q) ||
          u.displayName.toLowerCase().includes(q),
      )
      .slice(0, 30)
      .map((u) => toPublicUser(u, viewer));
    res.json({ users: list });
  });

  app.get('/api/users/:userId', requireAuth, (req: AuthRequest, res) => {
    const viewer = req.user!;
    const target = findUser(req.params.userId);
    if (!target || target.suspended) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    const allowed = canViewProfile(target, viewer);
    const posts = allowed
      ? db.state.posts
          .filter((p) => p.authorId === target.id)
          .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
          .map((p) => sanitizePost(p, viewer))
      : [];
    const reels = allowed
      ? db.state.reels
          .filter((r) => r.authorId === target.id)
          .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
          .map((r) => sanitizeReel(r, viewer))
      : [];
    const isOwner = viewer.id === target.id;
    const viewsCount = isOwner
      ? db.state.profilePictureViews.filter((v) => v.ownerId === target.id).length
      : undefined;
    res.json({
      user: toPublicUser(target, viewer),
      canViewContent: allowed,
      posts,
      reels,
      profilePictureViewsCount: viewsCount,
    });
  });

  app.post('/api/users/:userId/follow', requireAuth, (req: AuthRequest, res) => {
    const me = req.user!;
    const target = findUser(req.params.userId);
    if (!target || target.id === me.id) {
      res.status(400).json({ error: 'Invalid follow target' });
      return;
    }
    if (me.followingIds.includes(target.id)) {
      me.followingIds = me.followingIds.filter((id) => id !== target.id);
      target.followerIds = target.followerIds.filter((id) => id !== me.id);
      db.save();
      res.json({ isFollowing: false, followersCount: target.followerIds.length });
      return;
    }
    me.followingIds.push(target.id);
    if (!target.followerIds.includes(me.id)) target.followerIds.push(me.id);
    pushNotification(target.id, 'follow', `${me.displayName} started following you.`, me.id, me.id);
    db.save();
    res.json({ isFollowing: true, followersCount: target.followerIds.length });
  });

  app.post('/api/users/:userId/safety', requireAuth, (req: AuthRequest, res) => {
    const me = req.user!;
    const targetId = req.params.userId;
    const { action } = req.body as { action?: 'block' | 'mute' | 'restrict' };
    if (!findUser(targetId) || targetId === me.id || !action) {
      res.status(400).json({ error: 'Invalid action' });
      return;
    }
    const key = action === 'block' ? 'blockedIds' : action === 'mute' ? 'mutedIds' : 'restrictedIds';
    const active = me[key].includes(targetId);
    if (active) {
      me[key] = me[key].filter((id) => id !== targetId);
    } else {
      me[key].push(targetId);
      if (action === 'block') {
        me.followingIds = me.followingIds.filter((id) => id !== targetId);
        me.followerIds = me.followerIds.filter((id) => id !== targetId);
      }
    }
    db.save();
    res.json({ active: !active, user: toSelfUser(me) });
  });

  // --- SPECIAL FEATURE: Profile Picture Viewer Tracking ---
  app.post('/api/users/:userId/profile-picture/view', requireAuth, (req: AuthRequest, res) => {
    const viewer = req.user!;
    const owner = findUser(req.params.userId);
    if (!owner || owner.suspended) {
      res.status(404).json({ error: 'Profile not found' });
      return;
    }
    // Never count self-views
    if (viewer.id === owner.id) {
      res.json({ recorded: false, reason: 'self_view' });
      return;
    }
    // Respect block privacy
    if (owner.blockedIds.includes(viewer.id) || viewer.blockedIds.includes(owner.id)) {
      res.json({ recorded: false, reason: 'blocked' });
      return;
    }
    // Respect private account visibility
    if (owner.isPrivate && !owner.followerIds.includes(viewer.id)) {
      res.json({ recorded: false, reason: 'private_account' });
      return;
    }
    // Respect owner tracking preference
    if (!owner.trackProfileViews) {
      res.json({ recorded: false, reason: 'tracking_disabled' });
      return;
    }
    // Cooldown window deduplication so repeated opens don't inflate count
    const cooldownMs = Math.max(0, owner.profileViewCooldownMinutes) * 60 * 1000;
    const now = Date.now();
    const recent = db.state.profilePictureViews.find(
      (v) =>
        v.ownerId === owner.id &&
        v.viewerId === viewer.id &&
        now - new Date(v.viewedAt).getTime() < cooldownMs,
    );
    if (recent) {
      res.json({ recorded: false, reason: 'cooldown_active' });
      return;
    }
    const entry = {
      id: makeId('ppv'),
      ownerId: owner.id,
      viewerId: viewer.id,
      viewedAt: new Date(now).toISOString(),
    };
    db.state.profilePictureViews.unshift(entry);
    const totalCount = db.state.profilePictureViews.filter((v) => v.ownerId === owner.id).length;

    const payload = { ...entry, viewer: toPublicUser(viewer, owner), totalCount };
    emitToUser(owner.id, 'profile_view:new', payload);

    if (owner.notifyProfileViews) {
      pushNotification(
        owner.id,
        'profile_view',
        `${viewer.displayName} viewed your profile picture.`,
        viewer.id,
        owner.id,
      );
    }
    db.save();
    res.json({ recorded: true, totalCount, view: payload });
  });

  // Strictly owner-only viewer list
  app.get('/api/users/:userId/profile-picture/views', requireAuth, (req: AuthRequest, res) => {
    const requester = req.user!;
    const ownerId = req.params.userId;
    if (requester.id !== ownerId) {
      res.status(403).json({
        error: 'Only the profile picture owner can access their viewer list.',
      });
      return;
    }
    const views = db.state.profilePictureViews
      .filter((v) => v.ownerId === ownerId)
      .sort((a, b) => new Date(b.viewedAt).getTime() - new Date(a.viewedAt).getTime())
      .map((v) => {
        const viewer = findUser(v.viewerId);
        return {
          ...v,
          viewer: viewer ? toPublicUser(viewer, requester) : undefined,
        };
      });
    res.json({
      totalCount: views.length,
      trackingEnabled: requester.trackProfileViews,
      notificationsEnabled: requester.notifyProfileViews,
      cooldownMinutes: requester.profileViewCooldownMinutes,
      views,
    });
  });

  // --- Home Feed Posts ---
  app.get('/api/posts', requireAuth, (req: AuthRequest, res) => {
    const viewer = req.user!;
    const filter = String(req.query.filter || 'for-you');
    const tag = String(req.query.tag || '').trim().toLowerCase().replace(/^#/, '');
    const saved = req.query.saved === 'true';
    const offset = Math.max(0, Number(req.query.offset || 0));
    const limit = Math.min(30, Math.max(1, Number(req.query.limit || 10)));

    let list = db.state.posts.filter((p) => {
      const author = findUser(p.authorId);
      if (!author || author.suspended) return false;
      if (viewer.blockedIds.includes(author.id) || viewer.mutedIds.includes(author.id)) return false;
      if (!canViewProfile(author, viewer)) return false;
      return true;
    });

    if (saved) {
      list = list.filter((p) => viewer.savedPostIds.includes(p.id));
    } else if (tag) {
      list = list.filter((p) => p.hashtags.includes(tag));
    } else if (filter === 'following') {
      list = list.filter((p) => p.authorId === viewer.id || viewer.followingIds.includes(p.authorId));
    } else if (filter === 'trending') {
      list = [...list].sort(
        (a, b) =>
          b.likes.length * 2 + b.comments.length * 3 + b.sharesCount -
          (a.likes.length * 2 + a.comments.length * 3 + a.sharesCount),
      );
    }

    if (filter !== 'trending') {
      list = [...list].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      );
    }

    const total = list.length;
    const paged = list.slice(offset, offset + limit).map((p) => sanitizePost(p, viewer));
    res.json({ posts: paged, total, hasMore: offset + limit < total });
  });

  app.post('/api/posts', requireAuth, (req: AuthRequest, res) => {
    const me = req.user!;
    const { caption, mediaUrl, mediaType, filter, location, taggedUserIds } = req.body as {
      caption?: string;
      mediaUrl?: string;
      mediaType?: 'image' | 'video' | 'none';
      filter?: string;
      location?: string;
      taggedUserIds?: string[];
    };
    if ((!caption || !caption.trim()) && !mediaUrl) {
      res.status(400).json({ error: 'Post needs text or media' });
      return;
    }
    const cleanCaption = (caption || '').trim().slice(0, 1200);
    const post = {
      id: makeId('pst'),
      authorId: me.id,
      caption: cleanCaption,
      mediaUrl: (mediaUrl || '').slice(0, 500),
      mediaType: (mediaUrl ? (mediaType === 'video' ? 'video' : 'image') : 'none') as 'image' | 'video' | 'none',
      filter: filter || 'none',
      hashtags: extractHashtags(cleanCaption),
      taggedUserIds: Array.isArray(taggedUserIds) ? taggedUserIds.slice(0, 10) : [],
      location: (location || '').trim().slice(0, 80) || undefined,
      likes: [],
      comments: [],
      sharesCount: 0,
      isTrending: false,
      createdAt: new Date().toISOString(),
    };
    db.state.posts.unshift(post);
    post.taggedUserIds.forEach((uid) => {
      if (uid !== me.id) {
        pushNotification(uid, 'system', `${me.displayName} tagged you in a post.`, me.id, post.id);
      }
    });
    db.save();
    res.status(201).json({ post: sanitizePost(post, me) });
  });

  app.post('/api/posts/:id/like', requireAuth, (req: AuthRequest, res) => {
    const me = req.user!;
    const post = db.state.posts.find((p) => p.id === req.params.id);
    if (!post) {
      res.status(404).json({ error: 'Post not found' });
      return;
    }
    if (post.likes.includes(me.id)) {
      post.likes = post.likes.filter((id) => id !== me.id);
    } else {
      post.likes.push(me.id);
      if (post.authorId !== me.id) {
        pushNotification(post.authorId, 'like', `${me.displayName} liked your post.`, me.id, post.id);
      }
    }
    db.save();
    res.json({ liked: post.likes.includes(me.id), likesCount: post.likes.length });
  });

  app.post('/api/posts/:id/save', requireAuth, (req: AuthRequest, res) => {
    const me = req.user!;
    const { collectionName } = req.body as { collectionName?: string };
    const post = db.state.posts.find((p) => p.id === req.params.id);
    if (!post) {
      res.status(404).json({ error: 'Post not found' });
      return;
    }
    const isSaved = me.savedPostIds.includes(post.id);
    if (isSaved && !collectionName) {
      me.savedPostIds = me.savedPostIds.filter((id) => id !== post.id);
      me.collections.forEach((c) => {
        c.postIds = c.postIds.filter((id) => id !== post.id);
      });
    } else {
      if (!isSaved) me.savedPostIds.push(post.id);
      if (collectionName && collectionName.trim()) {
        const clean = collectionName.trim().slice(0, 40);
        let col = me.collections.find((c) => c.name.toLowerCase() === clean.toLowerCase());
        if (!col) {
          col = { id: makeId('col'), name: clean, postIds: [] };
          me.collections.push(col);
        }
        if (!col.postIds.includes(post.id)) col.postIds.push(post.id);
      }
    }
    db.save();
    res.json({ saved: me.savedPostIds.includes(post.id), collections: me.collections });
  });

  app.post('/api/posts/:id/comment', requireAuth, (req: AuthRequest, res) => {
    const me = req.user!;
    const post = db.state.posts.find((p) => p.id === req.params.id);
    const { text } = req.body as { text?: string };
    if (!post) {
      res.status(404).json({ error: 'Post not found' });
      return;
    }
    if (!text || !text.trim()) {
      res.status(400).json({ error: 'Comment text required' });
      return;
    }
    const cmt = {
      id: makeId('cmt'),
      authorId: me.id,
      text: text.trim().slice(0, 500),
      createdAt: new Date().toISOString(),
    };
    post.comments.push(cmt);
    if (post.authorId !== me.id) {
      pushNotification(post.authorId, 'comment', `${me.displayName} commented on your post.`, me.id, post.id);
    }
    db.save();
    res.status(201).json({ comment: { ...cmt, author: toPublicUser(me, me) } });
  });

  app.post('/api/posts/:id/share', requireAuth, (req: AuthRequest, res) => {
    const post = db.state.posts.find((p) => p.id === req.params.id);
    if (!post) {
      res.status(404).json({ error: 'Post not found' });
      return;
    }
    post.sharesCount += 1;
    db.save();
    res.json({ sharesCount: post.sharesCount });
  });

  app.delete('/api/posts/:id', requireAuth, (req: AuthRequest, res) => {
    const me = req.user!;
    const idx = db.state.posts.findIndex((p) => p.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Post not found' });
      return;
    }
    const post = db.state.posts[idx];
    if (post.authorId !== me.id && me.role !== 'admin') {
      res.status(403).json({ error: 'Not allowed' });
      return;
    }
    db.state.posts.splice(idx, 1);
    db.save();
    res.json({ ok: true });
  });

  // --- Reels ---
  app.get('/api/reels', requireAuth, (req: AuthRequest, res) => {
    const viewer = req.user!;
    const list = db.state.reels
      .filter((r) => {
        const a = findUser(r.authorId);
        return a && !a.suspended && !viewer.blockedIds.includes(a.id) && canViewProfile(a, viewer);
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .map((r) => sanitizeReel(r, viewer));
    res.json({ reels: list });
  });

  app.post('/api/reels', requireAuth, (req: AuthRequest, res) => {
    const me = req.user!;
    const { caption, mediaUrl, mediaType, audioTrack, filter } = req.body as {
      caption?: string;
      mediaUrl?: string;
      mediaType?: 'image' | 'video';
      audioTrack?: string;
      filter?: string;
    };
    if (!mediaUrl) {
      res.status(400).json({ error: 'Reel media required' });
      return;
    }
    const cleanCaption = (caption || '').trim().slice(0, 600);
    const reel = {
      id: makeId('rel'),
      authorId: me.id,
      caption: cleanCaption,
      mediaUrl,
      mediaType: (mediaType === 'video' ? 'video' : 'image') as 'image' | 'video',
      filter: filter || 'none',
      audioTrack: (audioTrack || 'Original Audio').trim().slice(0, 80),
      hashtags: extractHashtags(cleanCaption),
      likes: [],
      comments: [],
      viewsCount: 1,
      sharesCount: 0,
      createdAt: new Date().toISOString(),
    };
    db.state.reels.unshift(reel);
    db.save();
    res.status(201).json({ reel: sanitizeReel(reel, me) });
  });

  app.post('/api/reels/:id/like', requireAuth, (req: AuthRequest, res) => {
    const me = req.user!;
    const reel = db.state.reels.find((r) => r.id === req.params.id);
    if (!reel) {
      res.status(404).json({ error: 'Reel not found' });
      return;
    }
    if (reel.likes.includes(me.id)) {
      reel.likes = reel.likes.filter((id) => id !== me.id);
    } else {
      reel.likes.push(me.id);
      if (reel.authorId !== me.id) {
        pushNotification(reel.authorId, 'like', `${me.displayName} liked your reel.`, me.id, reel.id);
      }
    }
    db.save();
    res.json({ liked: reel.likes.includes(me.id), likesCount: reel.likes.length });
  });

  app.post('/api/reels/:id/save', requireAuth, (req: AuthRequest, res) => {
    const me = req.user!;
    const reel = db.state.reels.find((r) => r.id === req.params.id);
    if (!reel) {
      res.status(404).json({ error: 'Reel not found' });
      return;
    }
    if (me.savedReelIds.includes(reel.id)) {
      me.savedReelIds = me.savedReelIds.filter((id) => id !== reel.id);
    } else {
      me.savedReelIds.push(reel.id);
    }
    db.save();
    res.json({ saved: me.savedReelIds.includes(reel.id) });
  });

  app.post('/api/reels/:id/view', requireAuth, (req: AuthRequest, res) => {
    const reel = db.state.reels.find((r) => r.id === req.params.id);
    if (!reel) {
      res.status(404).json({ error: 'Reel not found' });
      return;
    }
    reel.viewsCount += 1;
    db.save();
    res.json({ viewsCount: reel.viewsCount });
  });

  app.post('/api/reels/:id/comment', requireAuth, (req: AuthRequest, res) => {
    const me = req.user!;
    const reel = db.state.reels.find((r) => r.id === req.params.id);
    const { text } = req.body as { text?: string };
    if (!reel || !text?.trim()) {
      res.status(400).json({ error: 'Invalid comment' });
      return;
    }
    const cmt = {
      id: makeId('rcmt'),
      authorId: me.id,
      text: text.trim().slice(0, 400),
      createdAt: new Date().toISOString(),
    };
    reel.comments.push(cmt);
    db.save();
    res.status(201).json({ comment: { ...cmt, author: toPublicUser(me, me) } });
  });

  // --- Stories (24h auto-expiring) ---
  app.get('/api/stories', requireAuth, (req: AuthRequest, res) => {
    cleanExpiredRecords();
    const viewer = req.user!;
    const list = db.state.stories
      .filter((s) => {
        const author = findUser(s.authorId);
        if (!author || author.suspended || viewer.blockedIds.includes(author.id)) return false;
        if (s.authorId === viewer.id) return true;
        if (s.privacy === 'followers' && !author.followerIds.includes(viewer.id)) return false;
        if (author.storyPrivacy === 'followers' && !author.followerIds.includes(viewer.id)) return false;
        return true;
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .map((s) => sanitizeStory(s, viewer));
    res.json({ stories: list });
  });

  app.post('/api/stories', requireAuth, (req: AuthRequest, res) => {
    const me = req.user!;
    const { mediaUrl, mediaType, overlayText, sticker, filter, privacy, bgGradient } = req.body as {
      mediaUrl?: string;
      mediaType?: 'image' | 'video' | 'text';
      overlayText?: string;
      sticker?: string;
      filter?: string;
      privacy?: 'everyone' | 'followers';
      bgGradient?: string;
    };
    const now = Date.now();
    const story = {
      id: makeId('sty'),
      authorId: me.id,
      mediaUrl: mediaUrl || '',
      mediaType: mediaType || (mediaUrl ? 'image' : 'text'),
      bgGradient: bgGradient || 'linear-gradient(135deg, #0F172A, #1D4ED8)',
      overlayText: (overlayText || '').trim().slice(0, 140),
      sticker: (sticker || '').trim().slice(0, 40),
      filter: filter || 'none',
      privacy: (privacy === 'followers' ? 'followers' : 'everyone') as 'everyone' | 'followers',
      viewerIds: [],
      reactions: [],
      replies: [],
      createdAt: new Date(now).toISOString(),
      expiresAt: new Date(now + 24 * 60 * 60 * 1000).toISOString(),
    };
    db.state.stories.unshift(story);
    db.save();
    broadcast('story:new', { storyId: story.id, authorId: me.id }, me.id);
    res.status(201).json({ story: sanitizeStory(story, me) });
  });

  app.post('/api/stories/:id/view', requireAuth, (req: AuthRequest, res) => {
    const me = req.user!;
    const story = db.state.stories.find((s) => s.id === req.params.id);
    if (!story) {
      res.status(404).json({ error: 'Story expired or not found' });
      return;
    }
    if (story.authorId !== me.id && !story.viewerIds.includes(me.id)) {
      story.viewerIds.push(me.id);
      db.save();
    }
    res.json({ viewersCount: story.viewerIds.length });
  });

  app.post('/api/stories/:id/react', requireAuth, (req: AuthRequest, res) => {
    const me = req.user!;
    const story = db.state.stories.find((s) => s.id === req.params.id);
    const { emoji } = req.body as { emoji?: string };
    if (!story || !emoji) {
      res.status(400).json({ error: 'Invalid reaction' });
      return;
    }
    story.reactions.push({ userId: me.id, emoji: emoji.slice(0, 8), createdAt: new Date().toISOString() });
    if (story.authorId !== me.id) {
      pushNotification(
        story.authorId,
        'story_reaction',
        `${me.displayName} reacted ${emoji} to your story.`,
        me.id,
        story.id,
      );
    }
    db.save();
    res.json({ ok: true });
  });

  app.post('/api/stories/:id/reply', requireAuth, (req: AuthRequest, res) => {
    const me = req.user!;
    const story = db.state.stories.find((s) => s.id === req.params.id);
    const { text } = req.body as { text?: string };
    if (!story || !text?.trim()) {
      res.status(400).json({ error: 'Reply text required' });
      return;
    }
    const reply = {
      id: makeId('srp'),
      userId: me.id,
      text: text.trim().slice(0, 300),
      createdAt: new Date().toISOString(),
    };
    story.replies.push(reply);
    if (story.authorId !== me.id) {
      pushNotification(
        story.authorId,
        'story_reaction',
        `${me.displayName} replied to your story: "${reply.text}"`,
        me.id,
        story.id,
      );
    }
    db.save();
    res.status(201).json({ reply: { ...reply, user: toPublicUser(me, me) } });
  });

  // --- Snaps & Streaks (Snapchat-style) ---
  app.get('/api/snaps', requireAuth, (req: AuthRequest, res) => {
    const me = req.user!;
    const incoming = db.state.snaps
      .filter((s) => s.recipientId === me.id && !s.viewedAt)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .map((s) => {
        const sender = findUser(s.senderId);
        return { ...s, sender: sender ? toPublicUser(sender, me) : undefined };
      });
    const sent = db.state.snaps
      .filter((s) => s.senderId === me.id)
      .slice(0, 20)
      .map((s) => {
        const recipient = findUser(s.recipientId);
        return { ...s, recipient: recipient ? toPublicUser(recipient, me) : undefined };
      });
    const streaks = db.state.streaks
      .filter((st) => st.userA === me.id || st.userB === me.id)
      .map((st) => {
        const fid = st.userA === me.id ? st.userB : st.userA;
        const friend = findUser(fid);
        return {
          friendId: fid,
          friend: friend ? toPublicUser(friend, me) : undefined,
          count: st.count,
          lastSnapAt: st.lastSnapAt,
        };
      })
      .sort((a, b) => b.count - a.count);

    res.json({ incoming, sent, streaks });
  });

  app.post('/api/snaps', requireAuth, (req: AuthRequest, res) => {
    const me = req.user!;
    const { recipientIds, mediaUrl, mediaType, filter, caption, durationSec } = req.body as {
      recipientIds?: string[];
      mediaUrl?: string;
      mediaType?: 'image' | 'video';
      filter?: string;
      caption?: string;
      durationSec?: number;
    };
    if (!mediaUrl || !Array.isArray(recipientIds) || recipientIds.length === 0) {
      res.status(400).json({ error: 'Media and at least one recipient required' });
      return;
    }
    const created = [];
    const nowIso = new Date().toISOString();
    for (const rid of recipientIds.slice(0, 10)) {
      const recipient = findUser(rid);
      if (!recipient || recipient.id === me.id) continue;
      const snap = {
        id: makeId('snp'),
        senderId: me.id,
        recipientId: rid,
        mediaUrl,
        mediaType: (mediaType === 'video' ? 'video' : 'image') as 'image' | 'video',
        filter: filter || 'none',
        caption: (caption || '').trim().slice(0, 140),
        durationSec: Math.max(2, Math.min(10, Number(durationSec || 5))),
        createdAt: nowIso,
      };
      db.state.snaps.unshift(snap);
      created.push(snap);

      // Update Snap Streak
      const pk = pairKey(me.id, rid);
      let streak = db.state.streaks.find((st) => st.pairKey === pk);
      if (streak) {
        streak.count += 1;
        streak.lastSnapAt = nowIso;
      } else {
        streak = {
          pairKey: pk,
          userA: me.id,
          userB: rid,
          count: 1,
          lastSnapAt: nowIso,
        };
        db.state.streaks.push(streak);
      }

      emitToUser(rid, 'snap:new', { ...snap, sender: toPublicUser(me, recipient) });
      pushNotification(rid, 'snap', `${me.displayName} sent you a disappearing snap.`, me.id, snap.id);
    }
    db.save();
    res.status(201).json({ snaps: created });
  });

  app.post('/api/snaps/:id/view', requireAuth, (req: AuthRequest, res) => {
    const me = req.user!;
    const snap = db.state.snaps.find((s) => s.id === req.params.id);
    if (!snap || snap.recipientId !== me.id) {
      res.status(404).json({ error: 'Snap not found' });
      return;
    }
    snap.viewedAt = new Date().toISOString();
    db.save();
    res.json({ ok: true, viewedAt: snap.viewedAt });
  });

  app.post('/api/snaps/:id/screenshot', requireAuth, (req: AuthRequest, res) => {
    const me = req.user!;
    const snap = db.state.snaps.find((s) => s.id === req.params.id);
    if (!snap) {
      res.status(404).json({ error: 'Snap not found' });
      return;
    }
    snap.screenshotAlerted = true;
    emitToUser(snap.senderId, 'screenshot:alert', {
      snapId: snap.id,
      byUser: toPublicUser(me),
    });
    pushNotification(
      snap.senderId,
      'screenshot',
      `${me.displayName} may have captured your snap.`,
      me.id,
      snap.id,
    );
    db.save();
    res.json({ ok: true });
  });

  // --- Chat & Messaging ---
  app.get('/api/conversations', requireAuth, (req: AuthRequest, res) => {
    cleanExpiredRecords();
    const me = req.user!;
    const convs = db.state.conversations
      .filter((c) => c.participantIds.includes(me.id))
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
      .map((c) => sanitizeConversation(c, me));
    res.json({ conversations: convs });
  });

  app.post('/api/conversations', requireAuth, (req: AuthRequest, res) => {
    const me = req.user!;
    const { participantIds, name, isGroup } = req.body as {
      participantIds?: string[];
      name?: string;
      isGroup?: boolean;
    };
    const ids = Array.from(new Set([me.id, ...(participantIds || [])])).filter((id) =>
      Boolean(findUser(id)),
    );
    if (ids.length < 2) {
      res.status(400).json({ error: 'Select at least one recipient' });
      return;
    }
    // Reuse 1:1 conversation if exists
    if (!isGroup && ids.length === 2) {
      const otherId = ids.find((id) => id !== me.id)!;
      const other = findUser(otherId)!;
      if (other.messagePrivacy === 'nobody') {
        res.status(403).json({ error: 'This user has disabled direct messages.' });
        return;
      }
      if (other.messagePrivacy === 'followers' && !other.followerIds.includes(me.id)) {
        res.status(403).json({ error: 'Only followers can message this user.' });
        return;
      }
      const existing = db.state.conversations.find(
        (c) =>
          !c.isGroup &&
          c.participantIds.length === 2 &&
          c.participantIds.includes(me.id) &&
          c.participantIds.includes(otherId),
      );
      if (existing) {
        res.json({ conversation: sanitizeConversation(existing, me) });
        return;
      }
    }
    const conv = {
      id: makeId('cnv'),
      isGroup: Boolean(isGroup || ids.length > 2),
      name: isGroup ? (name || 'New Group').trim().slice(0, 50) : undefined,
      participantIds: ids,
      disappearingSec: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    db.state.conversations.unshift(conv);
    db.save();
    res.status(201).json({ conversation: sanitizeConversation(conv, me) });
  });

  app.patch('/api/conversations/:id/disappearing', requireAuth, (req: AuthRequest, res) => {
    const me = req.user!;
    const conv = db.state.conversations.find((c) => c.id === req.params.id);
    if (!conv || !conv.participantIds.includes(me.id)) {
      res.status(404).json({ error: 'Conversation not found' });
      return;
    }
    const { seconds } = req.body as { seconds?: number };
    conv.disappearingSec = Math.max(0, Math.min(86400, Number(seconds || 0)));
    db.save();
    res.json({ disappearingSec: conv.disappearingSec });
  });

  app.get('/api/conversations/:id/messages', requireAuth, (req: AuthRequest, res) => {
    cleanExpiredRecords();
    const me = req.user!;
    const conv = db.state.conversations.find((c) => c.id === req.params.id);
    if (!conv || !conv.participantIds.includes(me.id)) {
      res.status(403).json({ error: 'Conversation not accessible' });
      return;
    }
    let changed = false;
    const msgs = db.state.messages
      .filter((m) => m.conversationId === conv.id)
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())
      .map((m) => {
        if (!m.deliveredTo.includes(me.id)) {
          m.deliveredTo.push(me.id);
          changed = true;
        }
        if (!m.seenBy.includes(me.id)) {
          m.seenBy.push(me.id);
          changed = true;
        }
        const sender = findUser(m.senderId);
        const replyMsg = m.replyToId
          ? db.state.messages.find((rm) => rm.id === m.replyToId)
          : undefined;
        return {
          ...m,
          text: m.deletedForAll ? 'Message deleted' : m.text,
          mediaUrl: m.deletedForAll ? undefined : m.mediaUrl,
          sender: sender ? toPublicUser(sender, me) : undefined,
          replyToPreview: replyMsg ? (replyMsg.deletedForAll ? 'Deleted' : replyMsg.text || '[Media]') : undefined,
        };
      });
    if (changed) {
      db.save();
      conv.participantIds.forEach((pid) => {
        if (pid !== me.id) {
          emitToUser(pid, 'chat:seen', { conversationId: conv.id, userId: me.id });
        }
      });
    }
    res.json({ messages: msgs });
  });

  app.post('/api/conversations/:id/messages', requireAuth, (req: AuthRequest, res) => {
    const me = req.user!;
    const conv = db.state.conversations.find((c) => c.id === req.params.id);
    if (!conv || !conv.participantIds.includes(me.id)) {
      res.status(403).json({ error: 'Conversation not accessible' });
      return;
    }
    const { text, mediaUrl, mediaType, replyToId } = req.body as {
      text?: string;
      mediaUrl?: string;
      mediaType?: 'image' | 'video' | 'audio';
      replyToId?: string;
    };
    if ((!text || !text.trim()) && !mediaUrl) {
      res.status(400).json({ error: 'Message content required' });
      return;
    }
    const now = Date.now();
    const disSec = conv.disappearingSec || 0;
    const msg = {
      id: makeId('msg'),
      conversationId: conv.id,
      senderId: me.id,
      text: (text || '').trim().slice(0, 2000),
      mediaUrl: mediaUrl || undefined,
      mediaType: mediaUrl ? mediaType || 'image' : undefined,
      replyToId: replyToId || undefined,
      reactions: [],
      deliveredTo: [me.id],
      seenBy: [me.id],
      disappearingSec: disSec || undefined,
      expiresAt: disSec > 0 ? new Date(now + disSec * 1000).toISOString() : undefined,
      createdAt: new Date(now).toISOString(),
    };
    db.state.messages.push(msg);
    conv.updatedAt = msg.createdAt;
    const replyMsg = msg.replyToId
      ? db.state.messages.find((rm) => rm.id === msg.replyToId)
      : undefined;
    const payload = {
      ...msg,
      sender: toPublicUser(me),
      replyToPreview: replyMsg ? replyMsg.text || '[Media]' : undefined,
    };

    conv.participantIds.forEach((pid) => {
      if (isUserOnline(pid) && !msg.deliveredTo.includes(pid)) {
        msg.deliveredTo.push(pid);
      }
      emitToUser(pid, 'chat:message', payload);
      if (pid !== me.id) {
        pushNotification(
          pid,
          'message',
          `${me.displayName}: ${msg.text || (msg.mediaType === 'audio' ? 'Voice message' : 'Sent media')}`.slice(0, 90),
          me.id,
          conv.id,
        );
      }
    });
    db.save();
    res.status(201).json({ message: payload });
  });

  app.post('/api/messages/:id/react', requireAuth, (req: AuthRequest, res) => {
    const me = req.user!;
    const msg = db.state.messages.find((m) => m.id === req.params.id);
    const { emoji } = req.body as { emoji?: string };
    if (!msg || !emoji) {
      res.status(400).json({ error: 'Invalid reaction' });
      return;
    }
    const conv = db.state.conversations.find((c) => c.id === msg.conversationId);
    if (!conv || !conv.participantIds.includes(me.id)) {
      res.status(403).json({ error: 'Not allowed' });
      return;
    }
    const existingIdx = msg.reactions.findIndex((r) => r.userId === me.id && r.emoji === emoji);
    if (existingIdx >= 0) {
      msg.reactions.splice(existingIdx, 1);
    } else {
      msg.reactions.push({ userId: me.id, emoji: emoji.slice(0, 8) });
    }
    db.save();
    conv.participantIds.forEach((pid) => {
      emitToUser(pid, 'chat:reaction', {
        conversationId: conv.id,
        messageId: msg.id,
        reactions: msg.reactions,
      });
    });
    res.json({ reactions: msg.reactions });
  });

  app.delete('/api/messages/:id', requireAuth, (req: AuthRequest, res) => {
    const me = req.user!;
    const msg = db.state.messages.find((m) => m.id === req.params.id);
    if (!msg) {
      res.status(404).json({ error: 'Message not found' });
      return;
    }
    if (msg.senderId !== me.id && me.role !== 'admin') {
      res.status(403).json({ error: 'Only sender can delete this message' });
      return;
    }
    msg.deletedForAll = true;
    msg.text = 'Message deleted';
    msg.mediaUrl = undefined;
    db.save();
    const conv = db.state.conversations.find((c) => c.id === msg.conversationId);
    conv?.participantIds.forEach((pid) => {
      emitToUser(pid, 'chat:deleted', { conversationId: conv.id, messageId: msg.id });
    });
    res.json({ ok: true });
  });

  // --- Explore ---
  app.get('/api/explore', requireAuth, (req: AuthRequest, res) => {
    const viewer = req.user!;
    const q = String(req.query.q || '').trim().toLowerCase().replace(/^#/, '');

    const tagCounts = new Map<string, number>();
    for (const p of db.state.posts) {
      p.hashtags.forEach((t) => tagCounts.set(t, (tagCounts.get(t) || 0) + 1));
    }
    for (const r of db.state.reels) {
      r.hashtags.forEach((t) => tagCounts.set(t, (tagCounts.get(t) || 0) + 1));
    }
    const trendingHashtags = Array.from(tagCounts.entries())
      .map(([tag, count]) => ({ tag, count }))
      .filter((h) => !q || h.tag.includes(q))
      .sort((a, b) => b.count - a.count)
      .slice(0, 12);

    const suggestedUsers = db.state.users
      .filter((u) => !u.suspended && u.id !== viewer.id && !viewer.blockedIds.includes(u.id))
      .filter((u) => !q || u.username.includes(q) || u.displayName.toLowerCase().includes(q))
      .map((u) => toPublicUser(u, viewer))
      .slice(0, 10);

    const posts = db.state.posts
      .filter((p) => {
        const a = findUser(p.authorId);
        if (!a || a.suspended || viewer.blockedIds.includes(a.id) || !canViewProfile(a, viewer)) return false;
        if (!q) return true;
        return p.caption.toLowerCase().includes(q) || p.hashtags.some((h) => h.includes(q));
      })
      .sort((a, b) => b.likes.length - a.likes.length)
      .slice(0, 12)
      .map((p) => sanitizePost(p, viewer));

    const reels = db.state.reels
      .filter((r) => {
        if (!q) return true;
        return r.caption.toLowerCase().includes(q) || r.hashtags.some((h) => h.includes(q));
      })
      .sort((a, b) => b.viewsCount - a.viewsCount)
      .slice(0, 8)
      .map((r) => sanitizeReel(r, viewer));

    res.json({ trendingHashtags, suggestedUsers, posts, reels });
  });

  // --- Notifications ---
  app.get('/api/notifications', requireAuth, (req: AuthRequest, res) => {
    const me = req.user!;
    const typeFilter = String(req.query.type || 'all');
    let list = db.state.notifications.filter((n) => n.recipientId === me.id);
    if (typeFilter !== 'all') {
      list = list.filter((n) => n.type === typeFilter);
    }
    const items = list.slice(0, 60).map((n) => {
      const actor = findUser(n.actorId);
      return { ...n, actor: actor ? toPublicUser(actor, me) : undefined };
    });
    res.json({ notifications: items });
  });

  app.post('/api/notifications/read-all', requireAuth, (req: AuthRequest, res) => {
    const me = req.user!;
    db.state.notifications.forEach((n) => {
      if (n.recipientId === me.id) n.read = true;
    });
    db.save();
    res.json({ ok: true });
  });

  // --- Live Streams ---
  app.get('/api/live', requireAuth, (req: AuthRequest, res) => {
    const me = req.user!;
    const streams = db.state.liveStreams
      .filter((l) => l.isActive)
      .map((l) => {
        const host = findUser(l.hostId);
        return {
          ...l,
          host: host ? toPublicUser(host, me) : undefined,
          viewersCount: l.viewerIds.length,
        };
      });
    res.json({ streams });
  });

  app.post('/api/live', requireAuth, (req: AuthRequest, res) => {
    const me = req.user!;
    const { title, category, coverUrl } = req.body as {
      title?: string;
      category?: string;
      coverUrl?: string;
    };
    const stream = {
      id: makeId('liv'),
      hostId: me.id,
      title: (title || `${me.displayName} is Live`).trim().slice(0, 80),
      category: (category || 'Social').trim().slice(0, 30),
      isActive: true,
      viewerIds: [],
      coverUrl: coverUrl || me.coverUrl || '/src/assets/images/connectx_cover_light_1798537556315.jpg',
      chat: [],
      startedAt: new Date().toISOString(),
    };
    db.state.liveStreams.unshift(stream);
    me.followerIds.forEach((fid) => {
      pushNotification(fid, 'live', `${me.displayName} started a live stream: ${stream.title}`, me.id, stream.id);
    });
    db.save();
    broadcast('live:started', { streamId: stream.id, hostId: me.id, title: stream.title });
    res.status(201).json({ stream: { ...stream, host: toPublicUser(me, me), viewersCount: 0 } });
  });

  app.post('/api/live/:id/end', requireAuth, (req: AuthRequest, res) => {
    const me = req.user!;
    const stream = db.state.liveStreams.find((l) => l.id === req.params.id);
    if (!stream || (stream.hostId !== me.id && me.role !== 'admin')) {
      res.status(403).json({ error: 'Not allowed' });
      return;
    }
    stream.isActive = false;
    db.save();
    broadcast('live:ended', { streamId: stream.id });
    res.json({ ok: true });
  });

  // --- Reports & Verification Requests ---
  app.post('/api/reports', requireAuth, (req: AuthRequest, res) => {
    const me = req.user!;
    const { targetType, targetId, reason } = req.body as {
      targetType?: 'user' | 'post' | 'message';
      targetId?: string;
      reason?: string;
    };
    if (!targetType || !targetId || !reason?.trim()) {
      res.status(400).json({ error: 'Report target and reason required' });
      return;
    }
    const report = {
      id: makeId('rpt'),
      reporterId: me.id,
      targetType,
      targetId,
      reason: reason.trim().slice(0, 400),
      status: 'open' as const,
      createdAt: new Date().toISOString(),
    };
    db.state.reports.unshift(report);
    db.save();
    res.status(201).json({ report });
  });

  app.post('/api/verification-requests', requireAuth, (req: AuthRequest, res) => {
    const me = req.user!;
    const { category, reason } = req.body as { category?: string; reason?: string };
    if (!category || !reason?.trim()) {
      res.status(400).json({ error: 'Category and reason required' });
      return;
    }
    const item = {
      id: makeId('vrf'),
      userId: me.id,
      category: category.trim().slice(0, 50),
      reason: reason.trim().slice(0, 300),
      status: 'pending' as const,
      createdAt: new Date().toISOString(),
    };
    db.state.verificationRequests.unshift(item);
    db.save();
    res.status(201).json({ request: item });
  });

  // --- Admin Dashboard Endpoints ---
  app.get('/api/admin/overview', requireAuth, requireAdmin, (_req, res) => {
    const analytics = {
      totalUsers: db.state.users.length,
      activeOnline: getOnlineUserIds().length,
      totalPosts: db.state.posts.length,
      totalReels: db.state.reels.length,
      totalStories: db.state.stories.length,
      totalMessages: db.state.messages.length,
      totalProfilePictureViews: db.state.profilePictureViews.length,
      openReports: db.state.reports.filter((r) => r.status === 'open').length,
      pendingVerifications: db.state.verificationRequests.filter((v) => v.status === 'pending').length,
      suspendedUsers: db.state.users.filter((u) => u.suspended).length,
      verifiedUsers: db.state.users.filter((u) => u.isVerified).length,
    };
    res.json({
      analytics,
      users: db.state.users.map((u) => ({
        ...toPublicUser(u),
        email: u.email,
      })),
      reports: db.state.reports.map((r) => {
        const rep = findUser(r.reporterId);
        return { ...r, reporter: rep ? toPublicUser(rep) : undefined };
      }),
      verificationRequests: db.state.verificationRequests.map((v) => {
        const u = findUser(v.userId);
        return { ...v, user: u ? toPublicUser(u) : undefined };
      }),
      auditLogs: db.state.auditLogs.slice(0, 40),
    });
  });

  app.post('/api/admin/users/:id/suspend', requireAuth, requireAdmin, (req: AuthRequest, res) => {
    const target = findUser(req.params.id);
    if (!target || target.role === 'admin') {
      res.status(400).json({ error: 'Cannot suspend this account' });
      return;
    }
    target.suspended = !target.suspended;
    if (target.suspended) {
      db.state.sessions = db.state.sessions.filter((s) => s.userId !== target.id);
    }
    db.logAudit(
      req.user!,
      target.suspended ? 'User suspended' : 'User reinstated',
      `@${target.username}`,
    );
    db.save();
    res.json({ suspended: target.suspended });
  });

  app.post('/api/admin/users/:id/verify', requireAuth, requireAdmin, (req: AuthRequest, res) => {
    const target = findUser(req.params.id);
    if (!target) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    target.isVerified = !target.isVerified;
    db.logAudit(
      req.user!,
      target.isVerified ? 'User verified' : 'Verification removed',
      `@${target.username}`,
    );
    db.save();
    res.json({ isVerified: target.isVerified });
  });

  app.patch('/api/admin/reports/:id', requireAuth, requireAdmin, (req: AuthRequest, res) => {
    const report = db.state.reports.find((r) => r.id === req.params.id);
    const { status } = req.body as { status?: 'resolved' | 'dismissed' };
    if (!report || !status) {
      res.status(400).json({ error: 'Invalid request' });
      return;
    }
    report.status = status;
    db.logAudit(req.user!, `Report ${status}`, `${report.targetType} ${report.targetId}`);
    db.save();
    res.json({ report });
  });

  app.patch('/api/admin/verifications/:id', requireAuth, requireAdmin, (req: AuthRequest, res) => {
    const v = db.state.verificationRequests.find((item) => item.id === req.params.id);
    const { status } = req.body as { status?: 'approved' | 'rejected' };
    if (!v || !status) {
      res.status(400).json({ error: 'Invalid request' });
      return;
    }
    v.status = status;
    const user = findUser(v.userId);
    if (user && status === 'approved') {
      user.isVerified = true;
      pushNotification(user.id, 'system', 'Your ConnectX verification request was approved!', req.user!.id);
    }
    db.logAudit(req.user!, `Verification ${status}`, `@${user?.username || v.userId}`);
    db.save();
    res.json({ verification: v });
  });

  // --- Vite middleware or static dist ---
  const server = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'Not found' });
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  // --- Attach WebSocket Server (/ws) ---
  const wss = new WebSocketServer({ server, path: '/ws' });
  wss.on('connection', (ws, req) => {
    const url = new URL(req.url || '/ws', `http://localhost:${PORT}`);
    const token = url.searchParams.get('token') || '';
    const user = getUserFromToken(token);
    if (!user) {
      ws.close(1008, 'Unauthorized');
      return;
    }
    if (!onlineSockets.has(user.id)) onlineSockets.set(user.id, new Set());
    onlineSockets.get(user.id)!.add(ws);
    broadcast('presence:update', { onlineUserIds: getOnlineUserIds() });

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(String(raw)) as { event?: string; payload?: Record<string, unknown> };
        if (!msg.event || !msg.payload) return;

        if (msg.event === 'chat:typing') {
          const convId = String(msg.payload.conversationId || '');
          const isTyping = Boolean(msg.payload.isTyping);
          const conv = db.state.conversations.find((c) => c.id === convId);
          if (conv && conv.participantIds.includes(user.id)) {
            conv.participantIds.forEach((pid) => {
              if (pid !== user.id) {
                emitToUser(pid, 'chat:typing', {
                  conversationId: convId,
                  userId: user.id,
                  displayName: user.displayName,
                  isTyping,
                });
              }
            });
          }
        }

        if (msg.event === 'call:signal') {
          const targetId = String(msg.payload.targetUserId || '');
          emitToUser(targetId, 'call:signal', {
            fromUser: toPublicUser(user),
            kind: msg.payload.kind,
            signal: msg.payload.signal,
            mode: msg.payload.mode,
          });
        }

        if (msg.event === 'live:join') {
          const streamId = String(msg.payload.streamId || '');
          const stream = db.state.liveStreams.find((l) => l.id === streamId && l.isActive);
          if (stream && !stream.viewerIds.includes(user.id)) {
            stream.viewerIds.push(user.id);
            broadcast('live:update', { streamId, viewersCount: stream.viewerIds.length });
          }
        }

        if (msg.event === 'live:leave') {
          const streamId = String(msg.payload.streamId || '');
          const stream = db.state.liveStreams.find((l) => l.id === streamId);
          if (stream) {
            stream.viewerIds = stream.viewerIds.filter((id) => id !== user.id);
            broadcast('live:update', { streamId, viewersCount: stream.viewerIds.length });
          }
        }

        if (msg.event === 'live:chat') {
          const streamId = String(msg.payload.streamId || '');
          const text = String(msg.payload.text || '').trim().slice(0, 240);
          const stream = db.state.liveStreams.find((l) => l.id === streamId && l.isActive);
          if (stream && text) {
            const entry = {
              id: makeId('lcht'),
              userId: user.id,
              username: user.username,
              text,
              createdAt: new Date().toISOString(),
            };
            stream.chat.push(entry);
            if (stream.chat.length > 100) stream.chat = stream.chat.slice(-100);
            db.save();
            broadcast('live:chat', { streamId, message: entry });
          }
        }
      } catch {
        // Ignore malformed socket frames
      }
    });

    ws.on('close', () => {
      const set = onlineSockets.get(user.id);
      if (set) {
        set.delete(ws);
        if (set.size === 0) onlineSockets.delete(user.id);
      }
      broadcast('presence:update', { onlineUserIds: getOnlineUserIds() });
    });
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`ConnectX server running at http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start ConnectX server:', err);
  process.exit(1);
});

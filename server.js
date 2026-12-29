// server.ts
import "dotenv/config";
import cookieParser from "cookie-parser";
import express from "express";
import crypto2 from "node:crypto";
import fs2 from "node:fs";
import http from "node:http";
import path2 from "node:path";
import { WebSocket, WebSocketServer } from "ws";

// server/db.ts
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
function resolveWritableDir(preferred, fallbackName) {
  try {
    if (!fs.existsSync(preferred)) fs.mkdirSync(preferred, { recursive: true });
    fs.accessSync(preferred, fs.constants.W_OK);
    return preferred;
  } catch {
    const fb = path.join("/tmp", "connectx", fallbackName);
    if (!fs.existsSync(fb)) fs.mkdirSync(fb, { recursive: true });
    return fb;
  }
}
var DATA_DIR = resolveWritableDir(path.resolve(process.cwd(), "data"), "data");
var DB_PATH = path.join(DATA_DIR, "connectx.json");
var UPLOADS_DIR = resolveWritableDir(path.resolve(process.cwd(), "uploads"), "uploads");
var IMG_TOKYO = "/src/assets/images/connectx_post_tokyo_1798537554882.jpg";
var IMG_COAST = "/src/assets/images/connectx_post_coast_1798537556852.jpg";
var IMG_STUDIO = "/src/assets/images/connectx_post_studio_1798537555220.jpg";
var IMG_URBAN_REEL = "/src/assets/images/connectx_reel_urban_1798537556195.jpg";
var IMG_ALPINE_REEL = "/src/assets/images/connectx_reel_alpine_1798537557198.jpg";
var IMG_COVER = "/src/assets/images/connectx_cover_light_1798537556315.jpg";
function makeId(prefix) {
  return `${prefix}_${crypto.randomBytes(8).toString("hex")}`;
}
function hashPassword(password, existingSalt) {
  const salt = existingSalt ?? crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return { hash, salt };
}
function verifyPassword(password, salt, storedHash) {
  const { hash } = hashPassword(password, salt);
  const a = Buffer.from(hash, "hex");
  const b = Buffer.from(storedHash, "hex");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
function hashToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}
function pairKey(a, b) {
  return [a, b].sort().join("::");
}
function extractHashtags(text) {
  const matches = text.match(/#[a-zA-Z0-9_]+/g) || [];
  return Array.from(new Set(matches.map((m) => m.slice(1).toLowerCase()))).slice(0, 12);
}
function seedDatabase() {
  const now = Date.now();
  const iso = (offsetMs = 0) => new Date(now + offsetMs).toISOString();
  const pw = hashPassword("Password123!");
  const uAlex = {
    id: "usr_alex",
    username: "alexrivera",
    displayName: "Alex Rivera",
    email: "alex@connectx.app",
    phone: "+14155550101",
    emailVerified: true,
    phoneVerified: true,
    passwordHash: pw.hash,
    passwordSalt: pw.salt,
    bio: "Product designer & photographer. Building visual stories and community tools on ConnectX.",
    website: "https://connectx.app",
    avatarUrl: "",
    avatarColor: "#2563EB",
    coverUrl: IMG_COVER,
    isPrivate: false,
    isVerified: true,
    role: "admin",
    trackProfileViews: true,
    notifyProfileViews: true,
    profileViewCooldownMinutes: 30,
    messagePrivacy: "everyone",
    storyPrivacy: "everyone",
    twoFactorEnabled: false,
    blockedIds: [],
    mutedIds: [],
    restrictedIds: [],
    followerIds: ["usr_maya", "usr_liam", "usr_sofia", "usr_noah"],
    followingIds: ["usr_maya", "usr_liam", "usr_sofia"],
    savedPostIds: ["pst_tokyo"],
    savedReelIds: ["rel_alpine"],
    collections: [{ id: "col_inspo", name: "Visual Inspo", postIds: ["pst_tokyo"] }],
    language: "en",
    suspended: false,
    createdAt: iso(-90 * 864e5)
  };
  const uMaya = {
    id: "usr_maya",
    username: "mayalin",
    displayName: "Maya Lin",
    email: "maya@connectx.app",
    phone: "+14155550102",
    emailVerified: true,
    phoneVerified: true,
    passwordHash: pw.hash,
    passwordSalt: pw.salt,
    bio: "Street & travel photography. Chasing twilight reflections between Tokyo and Lisbon.",
    website: "https://mayalin.studio",
    avatarUrl: IMG_TOKYO,
    avatarColor: "#0EA5E9",
    coverUrl: IMG_COAST,
    isPrivate: false,
    isVerified: true,
    role: "user",
    trackProfileViews: true,
    notifyProfileViews: true,
    profileViewCooldownMinutes: 15,
    messagePrivacy: "everyone",
    storyPrivacy: "everyone",
    twoFactorEnabled: false,
    blockedIds: [],
    mutedIds: [],
    restrictedIds: [],
    followerIds: ["usr_alex", "usr_liam", "usr_sofia", "usr_noah"],
    followingIds: ["usr_alex", "usr_sofia", "usr_noah"],
    savedPostIds: ["pst_coast"],
    savedReelIds: ["rel_urban"],
    collections: [{ id: "col_travel", name: "Trips", postIds: ["pst_coast"] }],
    language: "en",
    suspended: false,
    createdAt: iso(-72 * 864e5)
  };
  const uLiam = {
    id: "usr_liam",
    username: "liamc",
    displayName: "Liam Carter",
    email: "liam@connectx.app",
    phone: "+14155550103",
    emailVerified: true,
    phoneVerified: false,
    passwordHash: pw.hash,
    passwordSalt: pw.salt,
    bio: "Skate films, concrete architecture, and dusk edits.",
    website: "https://liamcarter.film",
    avatarUrl: IMG_URBAN_REEL,
    avatarColor: "#4F46E5",
    coverUrl: IMG_COVER,
    isPrivate: false,
    isVerified: false,
    role: "user",
    trackProfileViews: true,
    notifyProfileViews: true,
    profileViewCooldownMinutes: 60,
    messagePrivacy: "everyone",
    storyPrivacy: "everyone",
    twoFactorEnabled: false,
    blockedIds: [],
    mutedIds: [],
    restrictedIds: [],
    followerIds: ["usr_alex", "usr_maya"],
    followingIds: ["usr_alex", "usr_maya", "usr_noah"],
    savedPostIds: [],
    savedReelIds: [],
    collections: [],
    language: "en",
    suspended: false,
    createdAt: iso(-60 * 864e5)
  };
  const uSofia = {
    id: "usr_sofia",
    username: "sofiapark",
    displayName: "Sofia Park",
    email: "sofia@connectx.app",
    phone: "+14155550104",
    emailVerified: true,
    phoneVerified: true,
    passwordHash: pw.hash,
    passwordSalt: pw.salt,
    bio: "Industrial designer & analog film collector. Morning light enthusiast.",
    website: "",
    avatarUrl: IMG_STUDIO,
    avatarColor: "#0D9488",
    coverUrl: IMG_STUDIO,
    isPrivate: false,
    isVerified: true,
    role: "user",
    trackProfileViews: true,
    notifyProfileViews: true,
    profileViewCooldownMinutes: 30,
    messagePrivacy: "followers",
    storyPrivacy: "everyone",
    twoFactorEnabled: false,
    blockedIds: [],
    mutedIds: [],
    restrictedIds: [],
    followerIds: ["usr_alex", "usr_maya", "usr_noah"],
    followingIds: ["usr_alex", "usr_maya"],
    savedPostIds: ["pst_studio"],
    savedReelIds: [],
    collections: [],
    language: "en",
    suspended: false,
    createdAt: iso(-45 * 864e5)
  };
  const uNoah = {
    id: "usr_noah",
    username: "noahb",
    displayName: "Noah Bennett",
    email: "noah@connectx.app",
    phone: "+14155550105",
    emailVerified: true,
    phoneVerified: false,
    passwordHash: pw.hash,
    passwordSalt: pw.salt,
    bio: "Alpine trails, early alarms, and wide horizons.",
    website: "",
    avatarUrl: IMG_ALPINE_REEL,
    avatarColor: "#E11D48",
    coverUrl: IMG_ALPINE_REEL,
    isPrivate: false,
    isVerified: false,
    role: "user",
    trackProfileViews: true,
    notifyProfileViews: true,
    profileViewCooldownMinutes: 30,
    messagePrivacy: "everyone",
    storyPrivacy: "everyone",
    twoFactorEnabled: false,
    blockedIds: [],
    mutedIds: [],
    restrictedIds: [],
    followerIds: ["usr_maya", "usr_liam"],
    followingIds: ["usr_alex", "usr_maya", "usr_sofia"],
    savedPostIds: [],
    savedReelIds: [],
    collections: [],
    language: "en",
    suspended: false,
    createdAt: iso(-28 * 864e5)
  };
  const convDirect = {
    id: "cnv_alex_maya",
    isGroup: false,
    participantIds: ["usr_alex", "usr_maya"],
    disappearingSec: 0,
    createdAt: iso(-5 * 864e5),
    updatedAt: iso(-18 * 6e4)
  };
  const convGroup = {
    id: "cnv_creators",
    isGroup: true,
    name: "Weekend Shoot Crew",
    participantIds: ["usr_alex", "usr_maya", "usr_liam", "usr_sofia"],
    disappearingSec: 0,
    createdAt: iso(-4 * 864e5),
    updatedAt: iso(-42 * 6e4)
  };
  return {
    users: [uAlex, uMaya, uLiam, uSofia, uNoah],
    sessions: [],
    otps: [],
    posts: [
      {
        id: "pst_tokyo",
        authorId: "usr_maya",
        caption: "Rain just cleared out in Yanaka. Warm lanterns hitting wet asphalt never get old. #tokyo #streetphotography #twilight #connectx",
        mediaUrl: IMG_TOKYO,
        mediaType: "image",
        filter: "none",
        hashtags: ["tokyo", "streetphotography", "twilight", "connectx"],
        taggedUserIds: ["usr_alex"],
        location: "Tokyo, Japan",
        likes: ["usr_alex", "usr_liam", "usr_sofia", "usr_noah"],
        comments: [
          { id: "cmt_1", authorId: "usr_alex", text: "The reflections on the cobblestones are razor sharp.", createdAt: iso(-2 * 36e5) },
          { id: "cmt_2", authorId: "usr_sofia", text: "What lens did you bring for this walk?", createdAt: iso(-1 * 36e5) }
        ],
        sharesCount: 14,
        isTrending: true,
        createdAt: iso(-3 * 36e5)
      },
      {
        id: "pst_coast",
        authorId: "usr_alex",
        caption: "Golden hour from the upper cliff terrace before the boats head in. Taking a quiet weekend offline. #coast #goldenhour #travel",
        mediaUrl: IMG_COAST,
        mediaType: "image",
        filter: "none",
        hashtags: ["coast", "goldenhour", "travel"],
        taggedUserIds: ["usr_maya"],
        location: "Santorini, Greece",
        likes: ["usr_maya", "usr_sofia", "usr_noah"],
        comments: [
          { id: "cmt_3", authorId: "usr_maya", text: "Saving this spot for next summer!", createdAt: iso(-5 * 36e5) }
        ],
        sharesCount: 9,
        isTrending: true,
        createdAt: iso(-8 * 36e5)
      },
      {
        id: "pst_studio",
        authorId: "usr_sofia",
        caption: "Morning light across the desk before diving into product sketches. Analog camera always stays within reach. #studio #design #minimalism",
        mediaUrl: IMG_STUDIO,
        mediaType: "image",
        filter: "none",
        hashtags: ["studio", "design", "minimalism"],
        taggedUserIds: [],
        location: "Copenhagen",
        likes: ["usr_alex", "usr_maya"],
        comments: [],
        sharesCount: 6,
        isTrending: false,
        createdAt: iso(-22 * 36e5)
      }
    ],
    reels: [
      {
        id: "rel_urban",
        authorId: "usr_liam",
        caption: "Last run at the south plaza right before the lights flipped on. #skate #dusk #reels #city",
        mediaUrl: IMG_URBAN_REEL,
        mediaType: "image",
        filter: "none",
        audioTrack: "Golden Concrete \xB7 Instrumental Loop",
        hashtags: ["skate", "dusk", "reels", "city"],
        likes: ["usr_alex", "usr_maya", "usr_noah"],
        comments: [
          { id: "rcmt_1", authorId: "usr_alex", text: "That skyline silhouette is Unreal.", createdAt: iso(-36e5) }
        ],
        viewsCount: 4820,
        sharesCount: 38,
        createdAt: iso(-6 * 36e5)
      },
      {
        id: "rel_alpine",
        authorId: "usr_noah",
        caption: "4:30 AM wake-up was worth every step for this cloud line. #alpine #hiking #sunrise #nature",
        mediaUrl: IMG_ALPINE_REEL,
        mediaType: "image",
        filter: "none",
        audioTrack: "Morning Ridge \xB7 Ambient Synth",
        hashtags: ["alpine", "hiking", "sunrise", "nature"],
        likes: ["usr_alex", "usr_maya", "usr_sofia", "usr_liam"],
        comments: [],
        viewsCount: 9140,
        sharesCount: 72,
        createdAt: iso(-14 * 36e5)
      }
    ],
    stories: [
      {
        id: "sty_maya",
        authorId: "usr_maya",
        mediaUrl: IMG_TOKYO,
        mediaType: "image",
        overlayText: "Midnight walk in Yanaka",
        sticker: "Tokyo \xB7 22\xB0C",
        filter: "none",
        privacy: "everyone",
        viewerIds: ["usr_alex", "usr_sofia"],
        reactions: [{ userId: "usr_alex", emoji: "\u{1F525}", createdAt: iso(-2 * 36e5) }],
        replies: [],
        createdAt: iso(-4 * 36e5),
        expiresAt: iso(20 * 36e5)
      },
      {
        id: "sty_liam",
        authorId: "usr_liam",
        mediaUrl: IMG_URBAN_REEL,
        mediaType: "image",
        overlayText: "South plaza golden hour",
        sticker: "Live edit soon",
        filter: "warm",
        privacy: "everyone",
        viewerIds: ["usr_alex"],
        reactions: [],
        replies: [],
        createdAt: iso(-3 * 36e5),
        expiresAt: iso(21 * 36e5)
      },
      {
        id: "sty_noah",
        authorId: "usr_noah",
        mediaUrl: IMG_ALPINE_REEL,
        mediaType: "image",
        overlayText: "Above the clouds today",
        sticker: "3,120m",
        filter: "none",
        privacy: "everyone",
        viewerIds: [],
        reactions: [],
        replies: [],
        createdAt: iso(-1 * 36e5),
        expiresAt: iso(23 * 36e5)
      }
    ],
    snaps: [
      {
        id: "snp_1",
        senderId: "usr_maya",
        recipientId: "usr_alex",
        mediaUrl: IMG_COAST,
        mediaType: "image",
        filter: "warm",
        caption: "Wish you were seeing this view live!",
        durationSec: 6,
        createdAt: iso(-25 * 6e4)
      }
    ],
    streaks: [
      {
        pairKey: pairKey("usr_alex", "usr_maya"),
        userA: "usr_alex",
        userB: "usr_maya",
        count: 14,
        lastSnapAt: iso(-25 * 6e4)
      },
      {
        pairKey: pairKey("usr_alex", "usr_liam"),
        userA: "usr_alex",
        userB: "usr_liam",
        count: 6,
        lastSnapAt: iso(-14 * 36e5)
      }
    ],
    conversations: [convDirect, convGroup],
    messages: [
      {
        id: "msg_1",
        conversationId: convDirect.id,
        senderId: "usr_maya",
        text: "Hey Alex! Loved the golden hour cliff frame you posted earlier.",
        reactions: [{ userId: "usr_alex", emoji: "\u{1F64F}" }],
        deliveredTo: ["usr_alex", "usr_maya"],
        seenBy: ["usr_alex", "usr_maya"],
        createdAt: iso(-55 * 6e4)
      },
      {
        id: "msg_2",
        conversationId: convDirect.id,
        senderId: "usr_alex",
        text: "Thanks Maya! Your rain reflections in Tokyo are next level. Ready for Saturday shoot?",
        reactions: [],
        deliveredTo: ["usr_alex", "usr_maya"],
        seenBy: ["usr_alex", "usr_maya"],
        createdAt: iso(-30 * 6e4)
      },
      {
        id: "msg_3",
        conversationId: convDirect.id,
        senderId: "usr_maya",
        text: "Definitely \u2014 bringing the 35mm and sending the location pin in a bit.",
        reactions: [],
        deliveredTo: ["usr_alex", "usr_maya"],
        seenBy: ["usr_maya"],
        createdAt: iso(-18 * 6e4)
      },
      {
        id: "msg_4",
        conversationId: convGroup.id,
        senderId: "usr_liam",
        text: "Plaza lighting peaks around 6:40 PM this week.",
        reactions: [{ userId: "usr_sofia", emoji: "\u{1F44D}" }],
        deliveredTo: ["usr_alex", "usr_maya", "usr_liam", "usr_sofia"],
        seenBy: ["usr_alex", "usr_liam"],
        createdAt: iso(-42 * 6e4)
      }
    ],
    profilePictureViews: [
      {
        id: "ppv_1",
        ownerId: "usr_alex",
        viewerId: "usr_maya",
        viewedAt: iso(-12 * 6e4)
      },
      {
        id: "ppv_2",
        ownerId: "usr_alex",
        viewerId: "usr_sofia",
        viewedAt: iso(-75 * 6e4)
      },
      {
        id: "ppv_3",
        ownerId: "usr_alex",
        viewerId: "usr_liam",
        viewedAt: iso(-4 * 36e5)
      },
      {
        id: "ppv_4",
        ownerId: "usr_maya",
        viewerId: "usr_alex",
        viewedAt: iso(-2 * 36e5)
      }
    ],
    notifications: [
      {
        id: "ntf_1",
        recipientId: "usr_alex",
        actorId: "usr_maya",
        type: "profile_view",
        targetId: "usr_alex",
        text: "Maya Lin viewed your profile picture.",
        read: false,
        createdAt: iso(-12 * 6e4)
      },
      {
        id: "ntf_2",
        recipientId: "usr_alex",
        actorId: "usr_maya",
        type: "snap",
        targetId: "snp_1",
        text: "Maya Lin sent you a disappearing snap.",
        read: false,
        createdAt: iso(-25 * 6e4)
      },
      {
        id: "ntf_3",
        recipientId: "usr_alex",
        actorId: "usr_sofia",
        type: "profile_view",
        targetId: "usr_alex",
        text: "Sofia Park viewed your profile picture.",
        read: true,
        createdAt: iso(-75 * 6e4)
      },
      {
        id: "ntf_4",
        recipientId: "usr_alex",
        actorId: "usr_maya",
        type: "comment",
        targetId: "pst_coast",
        text: "Maya Lin commented on your post.",
        read: true,
        createdAt: iso(-5 * 36e5)
      }
    ],
    liveStreams: [
      {
        id: "liv_studio",
        hostId: "usr_sofia",
        title: "Editing Analog Film Scans Live",
        category: "Photography",
        isActive: true,
        viewerIds: ["usr_maya"],
        coverUrl: IMG_STUDIO,
        chat: [
          {
            id: "lcht_1",
            userId: "usr_maya",
            username: "mayalin",
            text: "Love the warm shadow contrast on that frame!",
            createdAt: iso(-8 * 6e4)
          }
        ],
        startedAt: iso(-20 * 6e4)
      }
    ],
    reports: [
      {
        id: "rpt_demo",
        reporterId: "usr_noah",
        targetType: "post",
        targetId: "pst_studio",
        reason: "Sample review request (demo moderation queue item)",
        status: "open",
        createdAt: iso(-12 * 36e5)
      }
    ],
    verificationRequests: [
      {
        id: "vrf_liam",
        userId: "usr_liam",
        category: "Creator / Filmmaker",
        reason: "Publishing original skate and architecture short films weekly.",
        status: "pending",
        createdAt: iso(-18 * 36e5)
      }
    ],
    auditLogs: [
      {
        id: "aud_1",
        actorId: "usr_alex",
        actorName: "Alex Rivera",
        action: "Platform initialized",
        detail: "ConnectX seed workspace ready with moderation and privacy rules.",
        createdAt: iso(-864e5)
      }
    ]
  };
}
var Database = class {
  constructor() {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(UPLOADS_DIR)) {
      fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    }
    if (fs.existsSync(DB_PATH)) {
      try {
        const raw = fs.readFileSync(DB_PATH, "utf8");
        this.data = JSON.parse(raw);
      } catch {
        this.data = seedDatabase();
        this.save();
      }
    } else {
      this.data = seedDatabase();
      this.save();
    }
  }
  get state() {
    return this.data;
  }
  save() {
    const tmpPath = `${DB_PATH}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(this.data, null, 2), "utf8");
    fs.renameSync(tmpPath, DB_PATH);
  }
  logAudit(actor, action, detail) {
    this.data.auditLogs.unshift({
      id: makeId("aud"),
      actorId: actor.id,
      actorName: actor.displayName,
      action,
      detail,
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    });
    if (this.data.auditLogs.length > 200) {
      this.data.auditLogs = this.data.auditLogs.slice(0, 200);
    }
  }
};
var db = new Database();

// server.ts
var PORT = Number(process.env.PORT || 3e3);
var SESSION_COOKIE = "cx_session";
var SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1e3;
var ALLOWED_UPLOAD_MIME = /* @__PURE__ */ new Map([
  ["image/jpeg", "jpg"],
  ["image/jpg", "jpg"],
  ["image/png", "png"],
  ["image/webp", "webp"],
  ["image/gif", "gif"],
  ["video/mp4", "mp4"],
  ["video/webm", "webm"],
  ["audio/webm", "webm"],
  ["audio/ogg", "ogg"],
  ["audio/mpeg", "mp3"],
  ["audio/mp4", "m4a"]
]);
var onlineSockets = /* @__PURE__ */ new Map();
function isUserOnline(userId) {
  const set = onlineSockets.get(userId);
  return !!set && set.size > 0;
}
function getOnlineUserIds() {
  return Array.from(onlineSockets.entries()).filter(([, set]) => set.size > 0).map(([uid]) => uid);
}
function emitToUser(userId, event, payload) {
  const set = onlineSockets.get(userId);
  if (!set) return;
  const msg = JSON.stringify({ event, payload });
  for (const ws of set) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(msg);
    }
  }
}
function broadcast(event, payload, excludeUserId) {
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
function toPublicUser(user, viewer) {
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
    createdAt: user.createdAt
  };
}
function toSelfUser(user) {
  const unreadNotifications = db.state.notifications.filter(
    (n) => n.recipientId === user.id && !n.read
  ).length;
  const userConvIds = new Set(
    db.state.conversations.filter((c) => c.participantIds.includes(user.id)).map((c) => c.id)
  );
  const unreadMessages = db.state.messages.filter(
    (m) => userConvIds.has(m.conversationId) && m.senderId !== user.id && !m.deletedForAll && !m.seenBy.includes(user.id)
  ).length;
  const profilePictureViewsCount = db.state.profilePictureViews.filter(
    (v) => v.ownerId === user.id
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
    profilePictureViewsCount
  };
}
function findUser(id) {
  if (!id) return void 0;
  return db.state.users.find((u) => u.id === id);
}
function pushNotification(recipientId, type, text, actorId, targetId) {
  const ntf = {
    id: makeId("ntf"),
    recipientId,
    actorId,
    type,
    targetId,
    text,
    read: false,
    createdAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  db.state.notifications.unshift(ntf);
  if (db.state.notifications.length > 500) {
    db.state.notifications = db.state.notifications.slice(0, 500);
  }
  const actor = findUser(actorId);
  emitToUser(recipientId, "notification:new", {
    ...ntf,
    actor: actor ? toPublicUser(actor) : void 0
  });
  return ntf;
}
function issueSession(res, userId) {
  const rawToken = crypto2.randomBytes(32).toString("hex");
  const tokenHash = hashToken(rawToken);
  db.state.sessions.push({
    tokenHash,
    userId,
    createdAt: (/* @__PURE__ */ new Date()).toISOString(),
    expiresAt: new Date(Date.now() + SESSION_TTL_MS).toISOString()
  });
  db.save();
  res.cookie(SESSION_COOKIE, rawToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: SESSION_TTL_MS,
    path: "/"
  });
  return rawToken;
}
function getUserFromToken(rawToken) {
  if (!rawToken) return void 0;
  const h = hashToken(rawToken);
  const now = Date.now();
  const sess = db.state.sessions.find((s) => s.tokenHash === h);
  if (!sess) return void 0;
  if (new Date(sess.expiresAt).getTime() < now) {
    db.state.sessions = db.state.sessions.filter((s) => s.tokenHash !== h);
    db.save();
    return void 0;
  }
  const user = findUser(sess.userId);
  if (!user || user.suspended) return void 0;
  return user;
}
function extractToken(req) {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    return authHeader.slice(7).trim();
  }
  const cookieToken = req.cookies?.[SESSION_COOKIE];
  if (typeof cookieToken === "string" && cookieToken.length > 0) {
    return cookieToken;
  }
  return void 0;
}
function requireAuth(req, res, next) {
  const token = extractToken(req);
  const user = getUserFromToken(token);
  if (!user) {
    res.status(401).json({ error: "Authentication required" });
    return;
  }
  req.user = user;
  req.sessionToken = token;
  next();
}
function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== "admin") {
    res.status(403).json({ error: "Admin access required" });
    return;
  }
  next();
}
function createOtp(target, purpose) {
  const code = String(crypto2.randomInt(1e5, 999999));
  db.state.otps = db.state.otps.filter(
    (o) => !(o.target === target && o.purpose === purpose && !o.used)
  );
  db.state.otps.push({
    id: makeId("otp"),
    target,
    purpose,
    code,
    expiresAt: new Date(Date.now() + 10 * 60 * 1e3).toISOString(),
    used: false
  });
  db.save();
  return code;
}
function consumeOtp(target, purpose, code) {
  const now = Date.now();
  const match = db.state.otps.find(
    (o) => o.target === target && o.purpose === purpose && o.code === code.trim() && !o.used && new Date(o.expiresAt).getTime() > now
  );
  if (!match) return false;
  match.used = true;
  db.save();
  return true;
}
function cleanExpiredRecords() {
  const now = Date.now();
  db.state.stories = db.state.stories.filter((s) => new Date(s.expiresAt).getTime() > now);
  db.state.messages = db.state.messages.filter(
    (m) => !m.expiresAt || new Date(m.expiresAt).getTime() > now
  );
}
function sanitizePost(p, viewer) {
  const author = findUser(p.authorId);
  return {
    ...p,
    author: author ? toPublicUser(author, viewer) : void 0,
    taggedUsers: p.taggedUserIds.map((id) => findUser(id)).filter((u) => Boolean(u)).map((u) => toPublicUser(u, viewer)),
    likesCount: p.likes.length,
    likedByMe: viewer ? p.likes.includes(viewer.id) : false,
    savedByMe: viewer ? viewer.savedPostIds.includes(p.id) : false,
    comments: p.comments.map((c) => {
      const ca = findUser(c.authorId);
      return { ...c, author: ca ? toPublicUser(ca, viewer) : void 0 };
    })
  };
}
function sanitizeReel(r, viewer) {
  const author = findUser(r.authorId);
  return {
    ...r,
    author: author ? toPublicUser(author, viewer) : void 0,
    likesCount: r.likes.length,
    likedByMe: viewer ? r.likes.includes(viewer.id) : false,
    savedByMe: viewer ? viewer.savedReelIds.includes(viewer.id) : false,
    comments: r.comments.map((c) => {
      const ca = findUser(c.authorId);
      return { ...c, author: ca ? toPublicUser(ca, viewer) : void 0 };
    })
  };
}
function sanitizeStory(s, viewer) {
  const author = findUser(s.authorId);
  const isOwner = viewer?.id === s.authorId;
  return {
    ...s,
    author: author ? toPublicUser(author, viewer) : void 0,
    viewers: isOwner ? s.viewerIds.map((id) => findUser(id)).filter((u) => Boolean(u)).map((u) => toPublicUser(u, viewer)) : void 0,
    replies: s.replies.map((rp) => {
      const ru = findUser(rp.userId);
      return { ...rp, user: ru ? toPublicUser(ru, viewer) : void 0 };
    }),
    seenByMe: viewer ? s.viewerIds.includes(viewer.id) : false
  };
}
function sanitizeConversation(c, viewer) {
  const convMsgs = db.state.messages.filter((m) => m.conversationId === c.id).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  const lastRaw = convMsgs[0];
  const lastSender = lastRaw ? findUser(lastRaw.senderId) : void 0;
  const unreadCount = convMsgs.filter(
    (m) => m.senderId !== viewer.id && !m.deletedForAll && !m.seenBy.includes(viewer.id)
  ).length;
  return {
    id: c.id,
    isGroup: c.isGroup,
    name: c.name,
    participantIds: c.participantIds,
    participants: c.participantIds.map((id) => findUser(id)).filter((u) => Boolean(u)).map((u) => toPublicUser(u, viewer)),
    lastMessage: lastRaw ? {
      ...lastRaw,
      sender: lastSender ? toPublicUser(lastSender, viewer) : void 0,
      text: lastRaw.deletedForAll ? "Message deleted" : lastRaw.text
    } : void 0,
    unreadCount,
    disappearingSec: c.disappearingSec,
    updatedAt: c.updatedAt
  };
}
function canViewProfile(target, viewer) {
  if (!target.isPrivate) return true;
  if (!viewer) return false;
  if (viewer.id === target.id || viewer.role === "admin") return true;
  return target.followerIds.includes(viewer.id);
}
async function startServer() {
  const app = express();
  app.set("trust proxy", 1);
  app.use(cookieParser());
  app.use(express.json({ limit: "30mb" }));
  app.use(
    "/uploads",
    express.static(UPLOADS_DIR, {
      dotfiles: "ignore",
      index: false,
      setHeaders: (res) => {
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.setHeader("Cache-Control", "public, max-age=86400");
      }
    })
  );
  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, onlineUsers: getOnlineUserIds().length });
  });
  app.post("/api/upload", requireAuth, (req, res) => {
    const { dataUrl } = req.body;
    if (!dataUrl || typeof dataUrl !== "string") {
      res.status(400).json({ error: "Missing dataUrl" });
      return;
    }
    const match = /^data:([a-zA-Z0-9/+.-]+);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
    if (!match) {
      res.status(400).json({ error: "Invalid base64 media payload" });
      return;
    }
    const mime = match[1].toLowerCase();
    const ext = ALLOWED_UPLOAD_MIME.get(mime);
    if (!ext) {
      res.status(400).json({ error: "Unsupported media format" });
      return;
    }
    const buf = Buffer.from(match[2], "base64");
    if (buf.length > 25 * 1024 * 1024) {
      res.status(413).json({ error: "File exceeds 25 MB limit" });
      return;
    }
    const filename = `${makeId("med")}.${ext}`;
    fs2.writeFileSync(path2.join(UPLOADS_DIR, filename), buf);
    res.json({
      url: `/uploads/${filename}`,
      mediaType: mime.startsWith("video/") ? "video" : mime.startsWith("audio/") ? "audio" : "image"
    });
  });
  app.post("/api/auth/register", (req, res) => {
    const { username, displayName, email, phone, password } = req.body;
    const cleanUsername = (username || "").trim().toLowerCase().replace(/[^a-z0-9_.]/g, "");
    const cleanEmail = (email || "").trim().toLowerCase();
    const cleanPhone = (phone || "").trim();
    if (!cleanUsername || cleanUsername.length < 3 || cleanUsername.length > 24) {
      res.status(400).json({ error: "Username must be 3\u201324 characters (letters, numbers, _, .)" });
      return;
    }
    if (!displayName || displayName.trim().length < 2) {
      res.status(400).json({ error: "Display name is required" });
      return;
    }
    if (!cleanEmail && !cleanPhone) {
      res.status(400).json({ error: "Email or phone number is required" });
      return;
    }
    if (!password || password.length < 6) {
      res.status(400).json({ error: "Password must be at least 6 characters" });
      return;
    }
    if (db.state.users.some((u) => u.username === cleanUsername)) {
      res.status(409).json({ error: "Username is already taken" });
      return;
    }
    if (cleanEmail && db.state.users.some((u) => u.email === cleanEmail)) {
      res.status(409).json({ error: "Email is already registered" });
      return;
    }
    if (cleanPhone && db.state.users.some((u) => u.phone === cleanPhone)) {
      res.status(409).json({ error: "Phone number is already registered" });
      return;
    }
    const palette = ["#2563EB", "#0EA5E9", "#4F46E5", "#0D9488", "#E11D48", "#D97706"];
    const { hash, salt } = hashPassword(password);
    const newUser = {
      id: makeId("usr"),
      username: cleanUsername,
      displayName: displayName.trim().slice(0, 50),
      email: cleanEmail || void 0,
      phone: cleanPhone || void 0,
      emailVerified: false,
      phoneVerified: false,
      passwordHash: hash,
      passwordSalt: salt,
      bio: "New on ConnectX.",
      website: "",
      avatarUrl: "",
      avatarColor: palette[crypto2.randomInt(0, palette.length)],
      coverUrl: "/src/assets/images/connectx_cover_light_1798537556315.jpg",
      isPrivate: false,
      isVerified: false,
      role: "user",
      trackProfileViews: true,
      notifyProfileViews: true,
      profileViewCooldownMinutes: 30,
      messagePrivacy: "everyone",
      storyPrivacy: "everyone",
      twoFactorEnabled: false,
      blockedIds: [],
      mutedIds: [],
      restrictedIds: [],
      followerIds: [],
      followingIds: ["usr_maya", "usr_alex"],
      savedPostIds: [],
      savedReelIds: [],
      collections: [],
      language: "en",
      suspended: false,
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    const maya = findUser("usr_maya");
    if (maya && !maya.followerIds.includes(newUser.id)) maya.followerIds.push(newUser.id);
    const alex = findUser("usr_alex");
    if (alex && !alex.followerIds.includes(newUser.id)) alex.followerIds.push(newUser.id);
    db.state.users.push(newUser);
    db.logAudit(newUser, "Account registered", `@${newUser.username} joined ConnectX`);
    const target = cleanEmail || cleanPhone;
    const purpose = cleanEmail ? "verify_email" : "verify_phone";
    const otpCode = createOtp(target, purpose);
    const token = issueSession(res, newUser.id);
    res.status(201).json({
      token,
      user: toSelfUser(newUser),
      verificationOtp: otpCode,
      // Returned for immediate in-app verification preview (no SMTP/SMS server configured)
      verificationTarget: target,
      verificationPurpose: purpose
    });
  });
  app.post("/api/auth/login", (req, res) => {
    const { identifier, password, otpCode } = req.body;
    const key = (identifier || "").trim().toLowerCase();
    if (!key || !password) {
      res.status(400).json({ error: "Credentials are required" });
      return;
    }
    const user = db.state.users.find(
      (u) => u.email === key || u.phone === identifier?.trim() || u.username === key
    );
    if (!user || !verifyPassword(password, user.passwordSalt, user.passwordHash)) {
      res.status(401).json({ error: "Invalid credentials" });
      return;
    }
    if (user.suspended) {
      res.status(403).json({ error: "This account has been suspended by an administrator." });
      return;
    }
    if (user.twoFactorEnabled) {
      if (!otpCode) {
        const code = createOtp(user.id, "2fa");
        res.status(202).json({
          requiresTwoFactor: true,
          message: "Enter the 6-digit verification code to finish signing in.",
          devOtpCode: code
        });
        return;
      }
      if (!consumeOtp(user.id, "2fa", otpCode)) {
        res.status(401).json({ error: "Invalid or expired verification code" });
        return;
      }
    }
    const token = issueSession(res, user.id);
    res.json({ token, user: toSelfUser(user) });
  });
  app.post("/api/auth/logout", (req, res) => {
    const token = extractToken(req);
    if (token) {
      const h = hashToken(token);
      db.state.sessions = db.state.sessions.filter((s) => s.tokenHash !== h);
      db.save();
    }
    res.clearCookie(SESSION_COOKIE, { path: "/" });
    res.json({ ok: true });
  });
  app.post("/api/auth/otp/request", (req, res) => {
    const { target, purpose } = req.body;
    const clean = (target || "").trim().toLowerCase();
    if (!clean || !purpose) {
      res.status(400).json({ error: "Target and purpose required" });
      return;
    }
    if (purpose === "reset_password") {
      const user = db.state.users.find(
        (u) => u.email === clean || u.phone === target?.trim() || u.username === clean
      );
      if (!user) {
        res.status(404).json({ error: "No account matches that email, phone, or username" });
        return;
      }
      const code2 = createOtp(user.id, "reset_password");
      res.json({ ok: true, devOtpCode: code2, message: "Password reset code generated." });
      return;
    }
    const code = createOtp(clean, purpose);
    res.json({ ok: true, devOtpCode: code, message: "Verification code generated." });
  });
  app.post("/api/auth/otp/verify", (req, res) => {
    const { target, purpose, code } = req.body;
    const clean = (target || "").trim().toLowerCase();
    if (!clean || !purpose || !code) {
      res.status(400).json({ error: "Target, purpose, and code required" });
      return;
    }
    const ok = consumeOtp(clean, purpose, code);
    if (!ok) {
      res.status(400).json({ error: "Invalid or expired code" });
      return;
    }
    const user = db.state.users.find((u) => u.email === clean || u.phone === target?.trim());
    if (user) {
      if (purpose === "verify_email") user.emailVerified = true;
      if (purpose === "verify_phone") user.phoneVerified = true;
      db.save();
    }
    res.json({ ok: true, user: user ? toSelfUser(user) : void 0 });
  });
  app.post("/api/auth/reset-password", (req, res) => {
    const { identifier, code, newPassword } = req.body;
    const key = (identifier || "").trim().toLowerCase();
    if (!key || !code || !newPassword || newPassword.length < 6) {
      res.status(400).json({ error: "Identifier, code, and 6+ char password are required" });
      return;
    }
    const user = db.state.users.find(
      (u) => u.email === key || u.phone === identifier?.trim() || u.username === key
    );
    if (!user || !consumeOtp(user.id, "reset_password", code)) {
      res.status(400).json({ error: "Invalid or expired reset code" });
      return;
    }
    const { hash, salt } = hashPassword(newPassword);
    user.passwordHash = hash;
    user.passwordSalt = salt;
    db.state.sessions = db.state.sessions.filter((s) => s.userId !== user.id);
    db.save();
    res.json({ ok: true, message: "Password updated. You can sign in now." });
  });
  app.get("/api/auth/me", requireAuth, (req, res) => {
    res.json({ user: toSelfUser(req.user) });
  });
  app.patch("/api/me", requireAuth, (req, res) => {
    const user = req.user;
    const { displayName, username, bio, website, avatarUrl, coverUrl, language } = req.body;
    if (typeof username === "string") {
      const clean = username.trim().toLowerCase().replace(/[^a-z0-9_.]/g, "");
      if (clean.length < 3 || clean.length > 24) {
        res.status(400).json({ error: "Username must be 3\u201324 characters" });
        return;
      }
      if (clean !== user.username && db.state.users.some((u) => u.username === clean)) {
        res.status(409).json({ error: "Username already taken" });
        return;
      }
      user.username = clean;
    }
    if (typeof displayName === "string" && displayName.trim().length >= 1) {
      user.displayName = displayName.trim().slice(0, 50);
    }
    if (typeof bio === "string") user.bio = bio.slice(0, 220);
    if (typeof website === "string") user.website = website.trim().slice(0, 120);
    if (typeof avatarUrl === "string") user.avatarUrl = avatarUrl.slice(0, 400);
    if (typeof coverUrl === "string") user.coverUrl = coverUrl.slice(0, 400);
    if (language && ["en", "es", "hi", "fr"].includes(language)) user.language = language;
    db.save();
    res.json({ user: toSelfUser(user) });
  });
  app.patch("/api/me/privacy", requireAuth, (req, res) => {
    const user = req.user;
    const {
      isPrivate,
      trackProfileViews,
      notifyProfileViews,
      profileViewCooldownMinutes,
      messagePrivacy,
      storyPrivacy,
      twoFactorEnabled
    } = req.body;
    if (typeof isPrivate === "boolean") user.isPrivate = isPrivate;
    if (typeof trackProfileViews === "boolean") user.trackProfileViews = trackProfileViews;
    if (typeof notifyProfileViews === "boolean") user.notifyProfileViews = notifyProfileViews;
    if (typeof profileViewCooldownMinutes === "number") {
      user.profileViewCooldownMinutes = Math.max(0, Math.min(1440, Math.round(profileViewCooldownMinutes)));
    }
    if (messagePrivacy && ["everyone", "followers", "nobody"].includes(messagePrivacy)) {
      user.messagePrivacy = messagePrivacy;
    }
    if (storyPrivacy && ["everyone", "followers"].includes(storyPrivacy)) {
      user.storyPrivacy = storyPrivacy;
    }
    if (typeof twoFactorEnabled === "boolean") user.twoFactorEnabled = twoFactorEnabled;
    db.save();
    res.json({ user: toSelfUser(user) });
  });
  app.delete("/api/me", requireAuth, (req, res) => {
    const uid = req.user.id;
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
      (v) => v.ownerId !== uid && v.viewerId !== uid
    );
    db.state.notifications = db.state.notifications.filter(
      (n) => n.recipientId !== uid && n.actorId !== uid
    );
    db.save();
    res.clearCookie(SESSION_COOKIE, { path: "/" });
    res.json({ ok: true });
  });
  app.get("/api/users", requireAuth, (req, res) => {
    const viewer = req.user;
    const q = String(req.query.q || "").trim().toLowerCase();
    const list = db.state.users.filter((u) => !u.suspended).filter((u) => !viewer.blockedIds.includes(u.id)).filter(
      (u) => !q || u.username.toLowerCase().includes(q) || u.displayName.toLowerCase().includes(q)
    ).slice(0, 30).map((u) => toPublicUser(u, viewer));
    res.json({ users: list });
  });
  app.get("/api/users/:userId", requireAuth, (req, res) => {
    const viewer = req.user;
    const target = findUser(req.params.userId);
    if (!target || target.suspended) {
      res.status(404).json({ error: "User not found" });
      return;
    }
    const allowed = canViewProfile(target, viewer);
    const posts = allowed ? db.state.posts.filter((p) => p.authorId === target.id).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()).map((p) => sanitizePost(p, viewer)) : [];
    const reels = allowed ? db.state.reels.filter((r) => r.authorId === target.id).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()).map((r) => sanitizeReel(r, viewer)) : [];
    const isOwner = viewer.id === target.id;
    const viewsCount = isOwner ? db.state.profilePictureViews.filter((v) => v.ownerId === target.id).length : void 0;
    res.json({
      user: toPublicUser(target, viewer),
      canViewContent: allowed,
      posts,
      reels,
      profilePictureViewsCount: viewsCount
    });
  });
  app.post("/api/users/:userId/follow", requireAuth, (req, res) => {
    const me = req.user;
    const target = findUser(req.params.userId);
    if (!target || target.id === me.id) {
      res.status(400).json({ error: "Invalid follow target" });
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
    pushNotification(target.id, "follow", `${me.displayName} started following you.`, me.id, me.id);
    db.save();
    res.json({ isFollowing: true, followersCount: target.followerIds.length });
  });
  app.post("/api/users/:userId/safety", requireAuth, (req, res) => {
    const me = req.user;
    const targetId = req.params.userId;
    const { action } = req.body;
    if (!findUser(targetId) || targetId === me.id || !action) {
      res.status(400).json({ error: "Invalid action" });
      return;
    }
    const key = action === "block" ? "blockedIds" : action === "mute" ? "mutedIds" : "restrictedIds";
    const active = me[key].includes(targetId);
    if (active) {
      me[key] = me[key].filter((id) => id !== targetId);
    } else {
      me[key].push(targetId);
      if (action === "block") {
        me.followingIds = me.followingIds.filter((id) => id !== targetId);
        me.followerIds = me.followerIds.filter((id) => id !== targetId);
      }
    }
    db.save();
    res.json({ active: !active, user: toSelfUser(me) });
  });
  app.post("/api/users/:userId/profile-picture/view", requireAuth, (req, res) => {
    const viewer = req.user;
    const owner = findUser(req.params.userId);
    if (!owner || owner.suspended) {
      res.status(404).json({ error: "Profile not found" });
      return;
    }
    if (viewer.id === owner.id) {
      res.json({ recorded: false, reason: "self_view" });
      return;
    }
    if (owner.blockedIds.includes(viewer.id) || viewer.blockedIds.includes(owner.id)) {
      res.json({ recorded: false, reason: "blocked" });
      return;
    }
    if (owner.isPrivate && !owner.followerIds.includes(viewer.id)) {
      res.json({ recorded: false, reason: "private_account" });
      return;
    }
    if (!owner.trackProfileViews) {
      res.json({ recorded: false, reason: "tracking_disabled" });
      return;
    }
    const cooldownMs = Math.max(0, owner.profileViewCooldownMinutes) * 60 * 1e3;
    const now = Date.now();
    const recent = db.state.profilePictureViews.find(
      (v) => v.ownerId === owner.id && v.viewerId === viewer.id && now - new Date(v.viewedAt).getTime() < cooldownMs
    );
    if (recent) {
      res.json({ recorded: false, reason: "cooldown_active" });
      return;
    }
    const entry = {
      id: makeId("ppv"),
      ownerId: owner.id,
      viewerId: viewer.id,
      viewedAt: new Date(now).toISOString()
    };
    db.state.profilePictureViews.unshift(entry);
    const totalCount = db.state.profilePictureViews.filter((v) => v.ownerId === owner.id).length;
    const payload = { ...entry, viewer: toPublicUser(viewer, owner), totalCount };
    emitToUser(owner.id, "profile_view:new", payload);
    if (owner.notifyProfileViews) {
      pushNotification(
        owner.id,
        "profile_view",
        `${viewer.displayName} viewed your profile picture.`,
        viewer.id,
        owner.id
      );
    }
    db.save();
    res.json({ recorded: true, totalCount, view: payload });
  });
  app.get("/api/users/:userId/profile-picture/views", requireAuth, (req, res) => {
    const requester = req.user;
    const ownerId = req.params.userId;
    if (requester.id !== ownerId) {
      res.status(403).json({
        error: "Only the profile picture owner can access their viewer list."
      });
      return;
    }
    const views = db.state.profilePictureViews.filter((v) => v.ownerId === ownerId).sort((a, b) => new Date(b.viewedAt).getTime() - new Date(a.viewedAt).getTime()).map((v) => {
      const viewer = findUser(v.viewerId);
      return {
        ...v,
        viewer: viewer ? toPublicUser(viewer, requester) : void 0
      };
    });
    res.json({
      totalCount: views.length,
      trackingEnabled: requester.trackProfileViews,
      notificationsEnabled: requester.notifyProfileViews,
      cooldownMinutes: requester.profileViewCooldownMinutes,
      views
    });
  });
  app.get("/api/posts", requireAuth, (req, res) => {
    const viewer = req.user;
    const filter = String(req.query.filter || "for-you");
    const tag = String(req.query.tag || "").trim().toLowerCase().replace(/^#/, "");
    const saved = req.query.saved === "true";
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
    } else if (filter === "following") {
      list = list.filter((p) => p.authorId === viewer.id || viewer.followingIds.includes(p.authorId));
    } else if (filter === "trending") {
      list = [...list].sort(
        (a, b) => b.likes.length * 2 + b.comments.length * 3 + b.sharesCount - (a.likes.length * 2 + a.comments.length * 3 + a.sharesCount)
      );
    }
    if (filter !== "trending") {
      list = [...list].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
    }
    const total = list.length;
    const paged = list.slice(offset, offset + limit).map((p) => sanitizePost(p, viewer));
    res.json({ posts: paged, total, hasMore: offset + limit < total });
  });
  app.post("/api/posts", requireAuth, (req, res) => {
    const me = req.user;
    const { caption, mediaUrl, mediaType, filter, location, taggedUserIds } = req.body;
    if ((!caption || !caption.trim()) && !mediaUrl) {
      res.status(400).json({ error: "Post needs text or media" });
      return;
    }
    const cleanCaption = (caption || "").trim().slice(0, 1200);
    const post = {
      id: makeId("pst"),
      authorId: me.id,
      caption: cleanCaption,
      mediaUrl: (mediaUrl || "").slice(0, 500),
      mediaType: mediaUrl ? mediaType === "video" ? "video" : "image" : "none",
      filter: filter || "none",
      hashtags: extractHashtags(cleanCaption),
      taggedUserIds: Array.isArray(taggedUserIds) ? taggedUserIds.slice(0, 10) : [],
      location: (location || "").trim().slice(0, 80) || void 0,
      likes: [],
      comments: [],
      sharesCount: 0,
      isTrending: false,
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    db.state.posts.unshift(post);
    post.taggedUserIds.forEach((uid) => {
      if (uid !== me.id) {
        pushNotification(uid, "system", `${me.displayName} tagged you in a post.`, me.id, post.id);
      }
    });
    db.save();
    res.status(201).json({ post: sanitizePost(post, me) });
  });
  app.post("/api/posts/:id/like", requireAuth, (req, res) => {
    const me = req.user;
    const post = db.state.posts.find((p) => p.id === req.params.id);
    if (!post) {
      res.status(404).json({ error: "Post not found" });
      return;
    }
    if (post.likes.includes(me.id)) {
      post.likes = post.likes.filter((id) => id !== me.id);
    } else {
      post.likes.push(me.id);
      if (post.authorId !== me.id) {
        pushNotification(post.authorId, "like", `${me.displayName} liked your post.`, me.id, post.id);
      }
    }
    db.save();
    res.json({ liked: post.likes.includes(me.id), likesCount: post.likes.length });
  });
  app.post("/api/posts/:id/save", requireAuth, (req, res) => {
    const me = req.user;
    const { collectionName } = req.body;
    const post = db.state.posts.find((p) => p.id === req.params.id);
    if (!post) {
      res.status(404).json({ error: "Post not found" });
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
          col = { id: makeId("col"), name: clean, postIds: [] };
          me.collections.push(col);
        }
        if (!col.postIds.includes(post.id)) col.postIds.push(post.id);
      }
    }
    db.save();
    res.json({ saved: me.savedPostIds.includes(post.id), collections: me.collections });
  });
  app.post("/api/posts/:id/comment", requireAuth, (req, res) => {
    const me = req.user;
    const post = db.state.posts.find((p) => p.id === req.params.id);
    const { text } = req.body;
    if (!post) {
      res.status(404).json({ error: "Post not found" });
      return;
    }
    if (!text || !text.trim()) {
      res.status(400).json({ error: "Comment text required" });
      return;
    }
    const cmt = {
      id: makeId("cmt"),
      authorId: me.id,
      text: text.trim().slice(0, 500),
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    post.comments.push(cmt);
    if (post.authorId !== me.id) {
      pushNotification(post.authorId, "comment", `${me.displayName} commented on your post.`, me.id, post.id);
    }
    db.save();
    res.status(201).json({ comment: { ...cmt, author: toPublicUser(me, me) } });
  });
  app.post("/api/posts/:id/share", requireAuth, (req, res) => {
    const post = db.state.posts.find((p) => p.id === req.params.id);
    if (!post) {
      res.status(404).json({ error: "Post not found" });
      return;
    }
    post.sharesCount += 1;
    db.save();
    res.json({ sharesCount: post.sharesCount });
  });
  app.delete("/api/posts/:id", requireAuth, (req, res) => {
    const me = req.user;
    const idx = db.state.posts.findIndex((p) => p.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: "Post not found" });
      return;
    }
    const post = db.state.posts[idx];
    if (post.authorId !== me.id && me.role !== "admin") {
      res.status(403).json({ error: "Not allowed" });
      return;
    }
    db.state.posts.splice(idx, 1);
    db.save();
    res.json({ ok: true });
  });
  app.get("/api/reels", requireAuth, (req, res) => {
    const viewer = req.user;
    const list = db.state.reels.filter((r) => {
      const a = findUser(r.authorId);
      return a && !a.suspended && !viewer.blockedIds.includes(a.id) && canViewProfile(a, viewer);
    }).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()).map((r) => sanitizeReel(r, viewer));
    res.json({ reels: list });
  });
  app.post("/api/reels", requireAuth, (req, res) => {
    const me = req.user;
    const { caption, mediaUrl, mediaType, audioTrack, filter } = req.body;
    if (!mediaUrl) {
      res.status(400).json({ error: "Reel media required" });
      return;
    }
    const cleanCaption = (caption || "").trim().slice(0, 600);
    const reel = {
      id: makeId("rel"),
      authorId: me.id,
      caption: cleanCaption,
      mediaUrl,
      mediaType: mediaType === "video" ? "video" : "image",
      filter: filter || "none",
      audioTrack: (audioTrack || "Original Audio").trim().slice(0, 80),
      hashtags: extractHashtags(cleanCaption),
      likes: [],
      comments: [],
      viewsCount: 1,
      sharesCount: 0,
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    db.state.reels.unshift(reel);
    db.save();
    res.status(201).json({ reel: sanitizeReel(reel, me) });
  });
  app.post("/api/reels/:id/like", requireAuth, (req, res) => {
    const me = req.user;
    const reel = db.state.reels.find((r) => r.id === req.params.id);
    if (!reel) {
      res.status(404).json({ error: "Reel not found" });
      return;
    }
    if (reel.likes.includes(me.id)) {
      reel.likes = reel.likes.filter((id) => id !== me.id);
    } else {
      reel.likes.push(me.id);
      if (reel.authorId !== me.id) {
        pushNotification(reel.authorId, "like", `${me.displayName} liked your reel.`, me.id, reel.id);
      }
    }
    db.save();
    res.json({ liked: reel.likes.includes(me.id), likesCount: reel.likes.length });
  });
  app.post("/api/reels/:id/save", requireAuth, (req, res) => {
    const me = req.user;
    const reel = db.state.reels.find((r) => r.id === req.params.id);
    if (!reel) {
      res.status(404).json({ error: "Reel not found" });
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
  app.post("/api/reels/:id/view", requireAuth, (req, res) => {
    const reel = db.state.reels.find((r) => r.id === req.params.id);
    if (!reel) {
      res.status(404).json({ error: "Reel not found" });
      return;
    }
    reel.viewsCount += 1;
    db.save();
    res.json({ viewsCount: reel.viewsCount });
  });
  app.post("/api/reels/:id/comment", requireAuth, (req, res) => {
    const me = req.user;
    const reel = db.state.reels.find((r) => r.id === req.params.id);
    const { text } = req.body;
    if (!reel || !text?.trim()) {
      res.status(400).json({ error: "Invalid comment" });
      return;
    }
    const cmt = {
      id: makeId("rcmt"),
      authorId: me.id,
      text: text.trim().slice(0, 400),
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    reel.comments.push(cmt);
    db.save();
    res.status(201).json({ comment: { ...cmt, author: toPublicUser(me, me) } });
  });
  app.get("/api/stories", requireAuth, (req, res) => {
    cleanExpiredRecords();
    const viewer = req.user;
    const list = db.state.stories.filter((s) => {
      const author = findUser(s.authorId);
      if (!author || author.suspended || viewer.blockedIds.includes(author.id)) return false;
      if (s.authorId === viewer.id) return true;
      if (s.privacy === "followers" && !author.followerIds.includes(viewer.id)) return false;
      if (author.storyPrivacy === "followers" && !author.followerIds.includes(viewer.id)) return false;
      return true;
    }).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()).map((s) => sanitizeStory(s, viewer));
    res.json({ stories: list });
  });
  app.post("/api/stories", requireAuth, (req, res) => {
    const me = req.user;
    const { mediaUrl, mediaType, overlayText, sticker, filter, privacy, bgGradient } = req.body;
    const now = Date.now();
    const story = {
      id: makeId("sty"),
      authorId: me.id,
      mediaUrl: mediaUrl || "",
      mediaType: mediaType || (mediaUrl ? "image" : "text"),
      bgGradient: bgGradient || "linear-gradient(135deg, #0F172A, #1D4ED8)",
      overlayText: (overlayText || "").trim().slice(0, 140),
      sticker: (sticker || "").trim().slice(0, 40),
      filter: filter || "none",
      privacy: privacy === "followers" ? "followers" : "everyone",
      viewerIds: [],
      reactions: [],
      replies: [],
      createdAt: new Date(now).toISOString(),
      expiresAt: new Date(now + 24 * 60 * 60 * 1e3).toISOString()
    };
    db.state.stories.unshift(story);
    db.save();
    broadcast("story:new", { storyId: story.id, authorId: me.id }, me.id);
    res.status(201).json({ story: sanitizeStory(story, me) });
  });
  app.post("/api/stories/:id/view", requireAuth, (req, res) => {
    const me = req.user;
    const story = db.state.stories.find((s) => s.id === req.params.id);
    if (!story) {
      res.status(404).json({ error: "Story expired or not found" });
      return;
    }
    if (story.authorId !== me.id && !story.viewerIds.includes(me.id)) {
      story.viewerIds.push(me.id);
      db.save();
    }
    res.json({ viewersCount: story.viewerIds.length });
  });
  app.post("/api/stories/:id/react", requireAuth, (req, res) => {
    const me = req.user;
    const story = db.state.stories.find((s) => s.id === req.params.id);
    const { emoji } = req.body;
    if (!story || !emoji) {
      res.status(400).json({ error: "Invalid reaction" });
      return;
    }
    story.reactions.push({ userId: me.id, emoji: emoji.slice(0, 8), createdAt: (/* @__PURE__ */ new Date()).toISOString() });
    if (story.authorId !== me.id) {
      pushNotification(
        story.authorId,
        "story_reaction",
        `${me.displayName} reacted ${emoji} to your story.`,
        me.id,
        story.id
      );
    }
    db.save();
    res.json({ ok: true });
  });
  app.post("/api/stories/:id/reply", requireAuth, (req, res) => {
    const me = req.user;
    const story = db.state.stories.find((s) => s.id === req.params.id);
    const { text } = req.body;
    if (!story || !text?.trim()) {
      res.status(400).json({ error: "Reply text required" });
      return;
    }
    const reply = {
      id: makeId("srp"),
      userId: me.id,
      text: text.trim().slice(0, 300),
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    story.replies.push(reply);
    if (story.authorId !== me.id) {
      pushNotification(
        story.authorId,
        "story_reaction",
        `${me.displayName} replied to your story: "${reply.text}"`,
        me.id,
        story.id
      );
    }
    db.save();
    res.status(201).json({ reply: { ...reply, user: toPublicUser(me, me) } });
  });
  app.get("/api/snaps", requireAuth, (req, res) => {
    const me = req.user;
    const incoming = db.state.snaps.filter((s) => s.recipientId === me.id && !s.viewedAt).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()).map((s) => {
      const sender = findUser(s.senderId);
      return { ...s, sender: sender ? toPublicUser(sender, me) : void 0 };
    });
    const sent = db.state.snaps.filter((s) => s.senderId === me.id).slice(0, 20).map((s) => {
      const recipient = findUser(s.recipientId);
      return { ...s, recipient: recipient ? toPublicUser(recipient, me) : void 0 };
    });
    const streaks = db.state.streaks.filter((st) => st.userA === me.id || st.userB === me.id).map((st) => {
      const fid = st.userA === me.id ? st.userB : st.userA;
      const friend = findUser(fid);
      return {
        friendId: fid,
        friend: friend ? toPublicUser(friend, me) : void 0,
        count: st.count,
        lastSnapAt: st.lastSnapAt
      };
    }).sort((a, b) => b.count - a.count);
    res.json({ incoming, sent, streaks });
  });
  app.post("/api/snaps", requireAuth, (req, res) => {
    const me = req.user;
    const { recipientIds, mediaUrl, mediaType, filter, caption, durationSec } = req.body;
    if (!mediaUrl || !Array.isArray(recipientIds) || recipientIds.length === 0) {
      res.status(400).json({ error: "Media and at least one recipient required" });
      return;
    }
    const created = [];
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    for (const rid of recipientIds.slice(0, 10)) {
      const recipient = findUser(rid);
      if (!recipient || recipient.id === me.id) continue;
      const snap = {
        id: makeId("snp"),
        senderId: me.id,
        recipientId: rid,
        mediaUrl,
        mediaType: mediaType === "video" ? "video" : "image",
        filter: filter || "none",
        caption: (caption || "").trim().slice(0, 140),
        durationSec: Math.max(2, Math.min(10, Number(durationSec || 5))),
        createdAt: nowIso
      };
      db.state.snaps.unshift(snap);
      created.push(snap);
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
          lastSnapAt: nowIso
        };
        db.state.streaks.push(streak);
      }
      emitToUser(rid, "snap:new", { ...snap, sender: toPublicUser(me, recipient) });
      pushNotification(rid, "snap", `${me.displayName} sent you a disappearing snap.`, me.id, snap.id);
    }
    db.save();
    res.status(201).json({ snaps: created });
  });
  app.post("/api/snaps/:id/view", requireAuth, (req, res) => {
    const me = req.user;
    const snap = db.state.snaps.find((s) => s.id === req.params.id);
    if (!snap || snap.recipientId !== me.id) {
      res.status(404).json({ error: "Snap not found" });
      return;
    }
    snap.viewedAt = (/* @__PURE__ */ new Date()).toISOString();
    db.save();
    res.json({ ok: true, viewedAt: snap.viewedAt });
  });
  app.post("/api/snaps/:id/screenshot", requireAuth, (req, res) => {
    const me = req.user;
    const snap = db.state.snaps.find((s) => s.id === req.params.id);
    if (!snap) {
      res.status(404).json({ error: "Snap not found" });
      return;
    }
    snap.screenshotAlerted = true;
    emitToUser(snap.senderId, "screenshot:alert", {
      snapId: snap.id,
      byUser: toPublicUser(me)
    });
    pushNotification(
      snap.senderId,
      "screenshot",
      `${me.displayName} may have captured your snap.`,
      me.id,
      snap.id
    );
    db.save();
    res.json({ ok: true });
  });
  app.get("/api/conversations", requireAuth, (req, res) => {
    cleanExpiredRecords();
    const me = req.user;
    const convs = db.state.conversations.filter((c) => c.participantIds.includes(me.id)).sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()).map((c) => sanitizeConversation(c, me));
    res.json({ conversations: convs });
  });
  app.post("/api/conversations", requireAuth, (req, res) => {
    const me = req.user;
    const { participantIds, name, isGroup } = req.body;
    const ids = Array.from(/* @__PURE__ */ new Set([me.id, ...participantIds || []])).filter(
      (id) => Boolean(findUser(id))
    );
    if (ids.length < 2) {
      res.status(400).json({ error: "Select at least one recipient" });
      return;
    }
    if (!isGroup && ids.length === 2) {
      const otherId = ids.find((id) => id !== me.id);
      const other = findUser(otherId);
      if (other.messagePrivacy === "nobody") {
        res.status(403).json({ error: "This user has disabled direct messages." });
        return;
      }
      if (other.messagePrivacy === "followers" && !other.followerIds.includes(me.id)) {
        res.status(403).json({ error: "Only followers can message this user." });
        return;
      }
      const existing = db.state.conversations.find(
        (c) => !c.isGroup && c.participantIds.length === 2 && c.participantIds.includes(me.id) && c.participantIds.includes(otherId)
      );
      if (existing) {
        res.json({ conversation: sanitizeConversation(existing, me) });
        return;
      }
    }
    const conv = {
      id: makeId("cnv"),
      isGroup: Boolean(isGroup || ids.length > 2),
      name: isGroup ? (name || "New Group").trim().slice(0, 50) : void 0,
      participantIds: ids,
      disappearingSec: 0,
      createdAt: (/* @__PURE__ */ new Date()).toISOString(),
      updatedAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    db.state.conversations.unshift(conv);
    db.save();
    res.status(201).json({ conversation: sanitizeConversation(conv, me) });
  });
  app.patch("/api/conversations/:id/disappearing", requireAuth, (req, res) => {
    const me = req.user;
    const conv = db.state.conversations.find((c) => c.id === req.params.id);
    if (!conv || !conv.participantIds.includes(me.id)) {
      res.status(404).json({ error: "Conversation not found" });
      return;
    }
    const { seconds } = req.body;
    conv.disappearingSec = Math.max(0, Math.min(86400, Number(seconds || 0)));
    db.save();
    res.json({ disappearingSec: conv.disappearingSec });
  });
  app.get("/api/conversations/:id/messages", requireAuth, (req, res) => {
    cleanExpiredRecords();
    const me = req.user;
    const conv = db.state.conversations.find((c) => c.id === req.params.id);
    if (!conv || !conv.participantIds.includes(me.id)) {
      res.status(403).json({ error: "Conversation not accessible" });
      return;
    }
    let changed = false;
    const msgs = db.state.messages.filter((m) => m.conversationId === conv.id).sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()).map((m) => {
      if (!m.deliveredTo.includes(me.id)) {
        m.deliveredTo.push(me.id);
        changed = true;
      }
      if (!m.seenBy.includes(me.id)) {
        m.seenBy.push(me.id);
        changed = true;
      }
      const sender = findUser(m.senderId);
      const replyMsg = m.replyToId ? db.state.messages.find((rm) => rm.id === m.replyToId) : void 0;
      return {
        ...m,
        text: m.deletedForAll ? "Message deleted" : m.text,
        mediaUrl: m.deletedForAll ? void 0 : m.mediaUrl,
        sender: sender ? toPublicUser(sender, me) : void 0,
        replyToPreview: replyMsg ? replyMsg.deletedForAll ? "Deleted" : replyMsg.text || "[Media]" : void 0
      };
    });
    if (changed) {
      db.save();
      conv.participantIds.forEach((pid) => {
        if (pid !== me.id) {
          emitToUser(pid, "chat:seen", { conversationId: conv.id, userId: me.id });
        }
      });
    }
    res.json({ messages: msgs });
  });
  app.post("/api/conversations/:id/messages", requireAuth, (req, res) => {
    const me = req.user;
    const conv = db.state.conversations.find((c) => c.id === req.params.id);
    if (!conv || !conv.participantIds.includes(me.id)) {
      res.status(403).json({ error: "Conversation not accessible" });
      return;
    }
    const { text, mediaUrl, mediaType, replyToId } = req.body;
    if ((!text || !text.trim()) && !mediaUrl) {
      res.status(400).json({ error: "Message content required" });
      return;
    }
    const now = Date.now();
    const disSec = conv.disappearingSec || 0;
    const msg = {
      id: makeId("msg"),
      conversationId: conv.id,
      senderId: me.id,
      text: (text || "").trim().slice(0, 2e3),
      mediaUrl: mediaUrl || void 0,
      mediaType: mediaUrl ? mediaType || "image" : void 0,
      replyToId: replyToId || void 0,
      reactions: [],
      deliveredTo: [me.id],
      seenBy: [me.id],
      disappearingSec: disSec || void 0,
      expiresAt: disSec > 0 ? new Date(now + disSec * 1e3).toISOString() : void 0,
      createdAt: new Date(now).toISOString()
    };
    db.state.messages.push(msg);
    conv.updatedAt = msg.createdAt;
    const replyMsg = msg.replyToId ? db.state.messages.find((rm) => rm.id === msg.replyToId) : void 0;
    const payload = {
      ...msg,
      sender: toPublicUser(me),
      replyToPreview: replyMsg ? replyMsg.text || "[Media]" : void 0
    };
    conv.participantIds.forEach((pid) => {
      if (isUserOnline(pid) && !msg.deliveredTo.includes(pid)) {
        msg.deliveredTo.push(pid);
      }
      emitToUser(pid, "chat:message", payload);
      if (pid !== me.id) {
        pushNotification(
          pid,
          "message",
          `${me.displayName}: ${msg.text || (msg.mediaType === "audio" ? "Voice message" : "Sent media")}`.slice(0, 90),
          me.id,
          conv.id
        );
      }
    });
    db.save();
    res.status(201).json({ message: payload });
  });
  app.post("/api/messages/:id/react", requireAuth, (req, res) => {
    const me = req.user;
    const msg = db.state.messages.find((m) => m.id === req.params.id);
    const { emoji } = req.body;
    if (!msg || !emoji) {
      res.status(400).json({ error: "Invalid reaction" });
      return;
    }
    const conv = db.state.conversations.find((c) => c.id === msg.conversationId);
    if (!conv || !conv.participantIds.includes(me.id)) {
      res.status(403).json({ error: "Not allowed" });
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
      emitToUser(pid, "chat:reaction", {
        conversationId: conv.id,
        messageId: msg.id,
        reactions: msg.reactions
      });
    });
    res.json({ reactions: msg.reactions });
  });
  app.delete("/api/messages/:id", requireAuth, (req, res) => {
    const me = req.user;
    const msg = db.state.messages.find((m) => m.id === req.params.id);
    if (!msg) {
      res.status(404).json({ error: "Message not found" });
      return;
    }
    if (msg.senderId !== me.id && me.role !== "admin") {
      res.status(403).json({ error: "Only sender can delete this message" });
      return;
    }
    msg.deletedForAll = true;
    msg.text = "Message deleted";
    msg.mediaUrl = void 0;
    db.save();
    const conv = db.state.conversations.find((c) => c.id === msg.conversationId);
    conv?.participantIds.forEach((pid) => {
      emitToUser(pid, "chat:deleted", { conversationId: conv.id, messageId: msg.id });
    });
    res.json({ ok: true });
  });
  app.get("/api/explore", requireAuth, (req, res) => {
    const viewer = req.user;
    const q = String(req.query.q || "").trim().toLowerCase().replace(/^#/, "");
    const tagCounts = /* @__PURE__ */ new Map();
    for (const p of db.state.posts) {
      p.hashtags.forEach((t) => tagCounts.set(t, (tagCounts.get(t) || 0) + 1));
    }
    for (const r of db.state.reels) {
      r.hashtags.forEach((t) => tagCounts.set(t, (tagCounts.get(t) || 0) + 1));
    }
    const trendingHashtags = Array.from(tagCounts.entries()).map(([tag, count]) => ({ tag, count })).filter((h) => !q || h.tag.includes(q)).sort((a, b) => b.count - a.count).slice(0, 12);
    const suggestedUsers = db.state.users.filter((u) => !u.suspended && u.id !== viewer.id && !viewer.blockedIds.includes(u.id)).filter((u) => !q || u.username.includes(q) || u.displayName.toLowerCase().includes(q)).map((u) => toPublicUser(u, viewer)).slice(0, 10);
    const posts = db.state.posts.filter((p) => {
      const a = findUser(p.authorId);
      if (!a || a.suspended || viewer.blockedIds.includes(a.id) || !canViewProfile(a, viewer)) return false;
      if (!q) return true;
      return p.caption.toLowerCase().includes(q) || p.hashtags.some((h) => h.includes(q));
    }).sort((a, b) => b.likes.length - a.likes.length).slice(0, 12).map((p) => sanitizePost(p, viewer));
    const reels = db.state.reels.filter((r) => {
      if (!q) return true;
      return r.caption.toLowerCase().includes(q) || r.hashtags.some((h) => h.includes(q));
    }).sort((a, b) => b.viewsCount - a.viewsCount).slice(0, 8).map((r) => sanitizeReel(r, viewer));
    res.json({ trendingHashtags, suggestedUsers, posts, reels });
  });
  app.get("/api/notifications", requireAuth, (req, res) => {
    const me = req.user;
    const typeFilter = String(req.query.type || "all");
    let list = db.state.notifications.filter((n) => n.recipientId === me.id);
    if (typeFilter !== "all") {
      list = list.filter((n) => n.type === typeFilter);
    }
    const items = list.slice(0, 60).map((n) => {
      const actor = findUser(n.actorId);
      return { ...n, actor: actor ? toPublicUser(actor, me) : void 0 };
    });
    res.json({ notifications: items });
  });
  app.post("/api/notifications/read-all", requireAuth, (req, res) => {
    const me = req.user;
    db.state.notifications.forEach((n) => {
      if (n.recipientId === me.id) n.read = true;
    });
    db.save();
    res.json({ ok: true });
  });
  app.get("/api/live", requireAuth, (req, res) => {
    const me = req.user;
    const streams = db.state.liveStreams.filter((l) => l.isActive).map((l) => {
      const host = findUser(l.hostId);
      return {
        ...l,
        host: host ? toPublicUser(host, me) : void 0,
        viewersCount: l.viewerIds.length
      };
    });
    res.json({ streams });
  });
  app.post("/api/live", requireAuth, (req, res) => {
    const me = req.user;
    const { title, category, coverUrl } = req.body;
    const stream = {
      id: makeId("liv"),
      hostId: me.id,
      title: (title || `${me.displayName} is Live`).trim().slice(0, 80),
      category: (category || "Social").trim().slice(0, 30),
      isActive: true,
      viewerIds: [],
      coverUrl: coverUrl || me.coverUrl || "/src/assets/images/connectx_cover_light_1798537556315.jpg",
      chat: [],
      startedAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    db.state.liveStreams.unshift(stream);
    me.followerIds.forEach((fid) => {
      pushNotification(fid, "live", `${me.displayName} started a live stream: ${stream.title}`, me.id, stream.id);
    });
    db.save();
    broadcast("live:started", { streamId: stream.id, hostId: me.id, title: stream.title });
    res.status(201).json({ stream: { ...stream, host: toPublicUser(me, me), viewersCount: 0 } });
  });
  app.post("/api/live/:id/end", requireAuth, (req, res) => {
    const me = req.user;
    const stream = db.state.liveStreams.find((l) => l.id === req.params.id);
    if (!stream || stream.hostId !== me.id && me.role !== "admin") {
      res.status(403).json({ error: "Not allowed" });
      return;
    }
    stream.isActive = false;
    db.save();
    broadcast("live:ended", { streamId: stream.id });
    res.json({ ok: true });
  });
  app.post("/api/reports", requireAuth, (req, res) => {
    const me = req.user;
    const { targetType, targetId, reason } = req.body;
    if (!targetType || !targetId || !reason?.trim()) {
      res.status(400).json({ error: "Report target and reason required" });
      return;
    }
    const report = {
      id: makeId("rpt"),
      reporterId: me.id,
      targetType,
      targetId,
      reason: reason.trim().slice(0, 400),
      status: "open",
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    db.state.reports.unshift(report);
    db.save();
    res.status(201).json({ report });
  });
  app.post("/api/verification-requests", requireAuth, (req, res) => {
    const me = req.user;
    const { category, reason } = req.body;
    if (!category || !reason?.trim()) {
      res.status(400).json({ error: "Category and reason required" });
      return;
    }
    const item = {
      id: makeId("vrf"),
      userId: me.id,
      category: category.trim().slice(0, 50),
      reason: reason.trim().slice(0, 300),
      status: "pending",
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    db.state.verificationRequests.unshift(item);
    db.save();
    res.status(201).json({ request: item });
  });
  app.get("/api/admin/overview", requireAuth, requireAdmin, (_req, res) => {
    const analytics = {
      totalUsers: db.state.users.length,
      activeOnline: getOnlineUserIds().length,
      totalPosts: db.state.posts.length,
      totalReels: db.state.reels.length,
      totalStories: db.state.stories.length,
      totalMessages: db.state.messages.length,
      totalProfilePictureViews: db.state.profilePictureViews.length,
      openReports: db.state.reports.filter((r) => r.status === "open").length,
      pendingVerifications: db.state.verificationRequests.filter((v) => v.status === "pending").length,
      suspendedUsers: db.state.users.filter((u) => u.suspended).length,
      verifiedUsers: db.state.users.filter((u) => u.isVerified).length
    };
    res.json({
      analytics,
      users: db.state.users.map((u) => ({
        ...toPublicUser(u),
        email: u.email
      })),
      reports: db.state.reports.map((r) => {
        const rep = findUser(r.reporterId);
        return { ...r, reporter: rep ? toPublicUser(rep) : void 0 };
      }),
      verificationRequests: db.state.verificationRequests.map((v) => {
        const u = findUser(v.userId);
        return { ...v, user: u ? toPublicUser(u) : void 0 };
      }),
      auditLogs: db.state.auditLogs.slice(0, 40)
    });
  });
  app.post("/api/admin/users/:id/suspend", requireAuth, requireAdmin, (req, res) => {
    const target = findUser(req.params.id);
    if (!target || target.role === "admin") {
      res.status(400).json({ error: "Cannot suspend this account" });
      return;
    }
    target.suspended = !target.suspended;
    if (target.suspended) {
      db.state.sessions = db.state.sessions.filter((s) => s.userId !== target.id);
    }
    db.logAudit(
      req.user,
      target.suspended ? "User suspended" : "User reinstated",
      `@${target.username}`
    );
    db.save();
    res.json({ suspended: target.suspended });
  });
  app.post("/api/admin/users/:id/verify", requireAuth, requireAdmin, (req, res) => {
    const target = findUser(req.params.id);
    if (!target) {
      res.status(404).json({ error: "User not found" });
      return;
    }
    target.isVerified = !target.isVerified;
    db.logAudit(
      req.user,
      target.isVerified ? "User verified" : "Verification removed",
      `@${target.username}`
    );
    db.save();
    res.json({ isVerified: target.isVerified });
  });
  app.patch("/api/admin/reports/:id", requireAuth, requireAdmin, (req, res) => {
    const report = db.state.reports.find((r) => r.id === req.params.id);
    const { status } = req.body;
    if (!report || !status) {
      res.status(400).json({ error: "Invalid request" });
      return;
    }
    report.status = status;
    db.logAudit(req.user, `Report ${status}`, `${report.targetType} ${report.targetId}`);
    db.save();
    res.json({ report });
  });
  app.patch("/api/admin/verifications/:id", requireAuth, requireAdmin, (req, res) => {
    const v = db.state.verificationRequests.find((item) => item.id === req.params.id);
    const { status } = req.body;
    if (!v || !status) {
      res.status(400).json({ error: "Invalid request" });
      return;
    }
    v.status = status;
    const user = findUser(v.userId);
    if (user && status === "approved") {
      user.isVerified = true;
      pushNotification(user.id, "system", "Your ConnectX verification request was approved!", req.user.id);
    }
    db.logAudit(req.user, `Verification ${status}`, `@${user?.username || v.userId}`);
    db.save();
    res.json({ verification: v });
  });
  const server = http.createServer(app);
  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path2.resolve(process.cwd(), "dist");
    app.use(express.static(distDir));
    app.get("*", (req, res) => {
      if (req.path.startsWith("/api/")) {
        res.status(404).json({ error: "Not found" });
        return;
      }
      res.sendFile(path2.join(distDir, "index.html"));
    });
  }
  const wss = new WebSocketServer({ server, path: "/ws" });
  wss.on("connection", (ws, req) => {
    const url = new URL(req.url || "/ws", `http://localhost:${PORT}`);
    const token = url.searchParams.get("token") || "";
    const user = getUserFromToken(token);
    if (!user) {
      ws.close(1008, "Unauthorized");
      return;
    }
    if (!onlineSockets.has(user.id)) onlineSockets.set(user.id, /* @__PURE__ */ new Set());
    onlineSockets.get(user.id).add(ws);
    broadcast("presence:update", { onlineUserIds: getOnlineUserIds() });
    ws.on("message", (raw) => {
      try {
        const msg = JSON.parse(String(raw));
        if (!msg.event || !msg.payload) return;
        if (msg.event === "chat:typing") {
          const convId = String(msg.payload.conversationId || "");
          const isTyping = Boolean(msg.payload.isTyping);
          const conv = db.state.conversations.find((c) => c.id === convId);
          if (conv && conv.participantIds.includes(user.id)) {
            conv.participantIds.forEach((pid) => {
              if (pid !== user.id) {
                emitToUser(pid, "chat:typing", {
                  conversationId: convId,
                  userId: user.id,
                  displayName: user.displayName,
                  isTyping
                });
              }
            });
          }
        }
        if (msg.event === "call:signal") {
          const targetId = String(msg.payload.targetUserId || "");
          emitToUser(targetId, "call:signal", {
            fromUser: toPublicUser(user),
            kind: msg.payload.kind,
            signal: msg.payload.signal,
            mode: msg.payload.mode
          });
        }
        if (msg.event === "live:join") {
          const streamId = String(msg.payload.streamId || "");
          const stream = db.state.liveStreams.find((l) => l.id === streamId && l.isActive);
          if (stream && !stream.viewerIds.includes(user.id)) {
            stream.viewerIds.push(user.id);
            broadcast("live:update", { streamId, viewersCount: stream.viewerIds.length });
          }
        }
        if (msg.event === "live:leave") {
          const streamId = String(msg.payload.streamId || "");
          const stream = db.state.liveStreams.find((l) => l.id === streamId);
          if (stream) {
            stream.viewerIds = stream.viewerIds.filter((id) => id !== user.id);
            broadcast("live:update", { streamId, viewersCount: stream.viewerIds.length });
          }
        }
        if (msg.event === "live:chat") {
          const streamId = String(msg.payload.streamId || "");
          const text = String(msg.payload.text || "").trim().slice(0, 240);
          const stream = db.state.liveStreams.find((l) => l.id === streamId && l.isActive);
          if (stream && text) {
            const entry = {
              id: makeId("lcht"),
              userId: user.id,
              username: user.username,
              text,
              createdAt: (/* @__PURE__ */ new Date()).toISOString()
            };
            stream.chat.push(entry);
            if (stream.chat.length > 100) stream.chat = stream.chat.slice(-100);
            db.save();
            broadcast("live:chat", { streamId, message: entry });
          }
        }
      } catch {
      }
    });
    ws.on("close", () => {
      const set = onlineSockets.get(user.id);
      if (set) {
        set.delete(ws);
        if (set.size === 0) onlineSockets.delete(user.id);
      }
      broadcast("presence:update", { onlineUserIds: getOnlineUserIds() });
    });
  });
  server.listen(PORT, "0.0.0.0", () => {
    console.log(`ConnectX server running at http://localhost:${PORT}`);
  });
}
startServer().catch((err) => {
  console.error("Failed to start ConnectX server:", err);
  process.exit(1);
});

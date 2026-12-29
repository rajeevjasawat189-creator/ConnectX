export type TabId = 'home' | 'explore' | 'create' | 'reels' | 'profile';
export type ViewMode =
  | TabId
  | 'messages'
  | 'notifications'
  | 'camera'
  | 'live'
  | 'settings'
  | 'admin'
  | 'user-profile';

export type LanguageCode = 'en' | 'es' | 'hi' | 'fr';

export interface Collection {
  id: string;
  name: string;
  postIds: string[];
}

export interface PublicUser {
  id: string;
  username: string;
  displayName: string;
  bio: string;
  website: string;
  avatarUrl: string;
  avatarColor: string;
  coverUrl: string;
  isPrivate: boolean;
  isVerified: boolean;
  role: 'user' | 'admin';
  followersCount: number;
  followingCount: number;
  postsCount: number;
  isFollowing?: boolean;
  isBlocked?: boolean;
  isMuted?: boolean;
  isRestricted?: boolean;
  trackProfileViews: boolean;
  messagePrivacy: 'everyone' | 'followers' | 'nobody';
  storyPrivacy: 'everyone' | 'followers';
  online?: boolean;
  suspended?: boolean;
  createdAt: string;
}

export interface SelfUser extends PublicUser {
  email?: string;
  phone?: string;
  emailVerified: boolean;
  phoneVerified: boolean;
  notifyProfileViews: boolean;
  profileViewCooldownMinutes: number;
  twoFactorEnabled: boolean;
  savedPostIds: string[];
  savedReelIds: string[];
  collections: Collection[];
  blockedIds: string[];
  mutedIds: string[];
  restrictedIds: string[];
  followerIds: string[];
  followingIds: string[];
  language: LanguageCode;
  unreadNotifications?: number;
  unreadMessages?: number;
  profilePictureViewsCount?: number;
}

export interface CommentItem {
  id: string;
  authorId: string;
  author?: PublicUser;
  text: string;
  createdAt: string;
}

export interface PostItem {
  id: string;
  authorId: string;
  author?: PublicUser;
  caption: string;
  mediaUrl: string;
  mediaType: 'image' | 'video' | 'none';
  filter?: string;
  hashtags: string[];
  taggedUserIds: string[];
  taggedUsers?: PublicUser[];
  location?: string;
  likes: string[];
  likesCount: number;
  likedByMe: boolean;
  savedByMe: boolean;
  comments: CommentItem[];
  sharesCount: number;
  isTrending?: boolean;
  createdAt: string;
}

export interface ReelItem {
  id: string;
  authorId: string;
  author?: PublicUser;
  caption: string;
  mediaUrl: string;
  mediaType: 'image' | 'video';
  filter?: string;
  audioTrack: string;
  hashtags: string[];
  likes: string[];
  likesCount: number;
  likedByMe: boolean;
  savedByMe: boolean;
  comments: CommentItem[];
  viewsCount: number;
  sharesCount: number;
  createdAt: string;
}

export interface StoryItem {
  id: string;
  authorId: string;
  author?: PublicUser;
  mediaUrl: string;
  mediaType: 'image' | 'video' | 'text';
  bgGradient?: string;
  overlayText?: string;
  sticker?: string;
  filter?: string;
  privacy: 'everyone' | 'followers';
  viewerIds: string[];
  viewers?: PublicUser[];
  reactions: { userId: string; emoji: string; createdAt: string }[];
  replies: { id: string; userId: string; user?: PublicUser; text: string; createdAt: string }[];
  seenByMe: boolean;
  createdAt: string;
  expiresAt: string;
}

export interface SnapItem {
  id: string;
  senderId: string;
  sender?: PublicUser;
  recipientId: string;
  recipient?: PublicUser;
  mediaUrl: string;
  mediaType: 'image' | 'video';
  filter?: string;
  caption?: string;
  durationSec: number;
  viewedAt?: string;
  screenshotAlerted?: boolean;
  createdAt: string;
}

export interface StreakItem {
  friendId: string;
  friend?: PublicUser;
  count: number;
  lastSnapAt: string;
}

export interface MessageItem {
  id: string;
  conversationId: string;
  senderId: string;
  sender?: PublicUser;
  text: string;
  mediaUrl?: string;
  mediaType?: 'image' | 'video' | 'audio';
  replyToId?: string;
  replyToPreview?: string;
  reactions: { userId: string; emoji: string }[];
  deliveredTo: string[];
  seenBy: string[];
  disappearingSec?: number;
  expiresAt?: string;
  deletedForAll?: boolean;
  createdAt: string;
}

export interface ConversationItem {
  id: string;
  isGroup: boolean;
  name?: string;
  participantIds: string[];
  participants: PublicUser[];
  lastMessage?: MessageItem;
  unreadCount: number;
  disappearingSec: number;
  updatedAt: string;
}

export interface ProfilePictureViewItem {
  id: string;
  ownerId: string;
  viewerId: string;
  viewer?: PublicUser;
  viewedAt: string;
}

export interface NotificationItem {
  id: string;
  recipientId: string;
  actorId?: string;
  actor?: PublicUser;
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

export interface LiveStreamItem {
  id: string;
  hostId: string;
  host?: PublicUser;
  title: string;
  category: string;
  isActive: boolean;
  viewerIds: string[];
  viewersCount: number;
  coverUrl: string;
  chat: { id: string; userId: string; username: string; text: string; createdAt: string }[];
  startedAt: string;
}

export interface ReportItem {
  id: string;
  reporterId: string;
  reporter?: PublicUser;
  targetType: 'user' | 'post' | 'message';
  targetId: string;
  reason: string;
  status: 'open' | 'resolved' | 'dismissed';
  createdAt: string;
}

export interface VerificationRequestItem {
  id: string;
  userId: string;
  user?: PublicUser;
  category: string;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
}

export interface AuditLogItem {
  id: string;
  actorId: string;
  actorName: string;
  action: string;
  detail: string;
  createdAt: string;
}

export interface AdminAnalytics {
  totalUsers: number;
  activeOnline: number;
  totalPosts: number;
  totalReels: number;
  totalStories: number;
  totalMessages: number;
  totalProfilePictureViews: number;
  openReports: number;
  pendingVerifications: number;
  suspendedUsers: number;
  verifiedUsers: number;
}

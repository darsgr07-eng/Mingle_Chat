export type ThemeMode = 'light' | 'dark';
export type PrivacyVisibility = 'everyone' | 'contacts' | 'nobody';
export type FontSizeOption = 'small' | 'medium' | 'large';
export type DisappearingMode = 'off' | '24h' | '7d' | '90d';
export type MessageStatus = 'sent' | 'delivered' | 'read';
export type MessageType = 'text' | 'image' | 'audio' | 'document' | 'location' | 'system';
export type ChatType = 'direct' | 'group' | 'community';
export type CallType = 'audio' | 'video';
export type CallStatus = 'ringing' | 'connected' | 'ended' | 'declined' | 'missed';
export type MainTab = 'chats' | 'updates' | 'communities' | 'calls';
export type SendPermission = 'everyone' | 'admins';
export type CommunityVisibility = 'public' | 'private';

export interface UserAccount {
  uid: string;
  email: string;
  displayName: string;
  username?: string;
  phone: string;
  phoneVerified?: boolean;
  phoneVerifiedAtMs?: number;
  about: string;
  photoURL: string;
  theme: ThemeMode;
  wallpaper: string;
  readReceipts: boolean;
  lastSeenVisibility: PrivacyVisibility;
  profilePhotoVisibility: PrivacyVisibility;
  enterToSend: boolean;
  notificationsEnabled: boolean;
  mediaAutoDownload: boolean;
  fontSize: FontSizeOption;
  dateOfBirth?: string;
  parentalApproved?: boolean;
  onboarded: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ContactEntry {
  contactId: string;
  ownerId: string;
  targetUid: string;
  name: string;
  phone: string;
  about: string;
  avatar: string;
  isBlocked: boolean;
  isOnline: boolean;
  lastSeenText: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ChatThread {
  chatId: string;
  ownerId: string;
  type: ChatType;
  title: string;
  subtitle: string;
  avatar: string;
  participantIds: string[];
  participantNames: string[];
  adminIds?: string[];
  whoCanSend?: SendPermission;
  isPrivate?: boolean;
  pinnedBy: string[];
  archivedBy: string[];
  mutedBy: string[];
  lockedBy?: string[];
  lastMessageText: string;
  lastMessageSenderId: string;
  lastMessageStatus: MessageStatus;
  unreadCount: number;
  disappearingMode: DisappearingMode;
  lastMessageAtMs: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ChatMessage {
  messageId: string;
  chatId: string;
  senderId: string;
  senderName: string;
  participantIds: string[];
  type: MessageType;
  text: string;
  mediaUrl: string;
  audioDurationSec: number;
  replyToId: string;
  replyToSender: string;
  replyToText: string;
  reactionEmoji: string;
  starredBy: string[];
  deletedFor: string[];
  isDeletedForEveryone: boolean;
  isEdited?: boolean;
  editedAtMs?: number;
  status: MessageStatus;
  createdAtMs: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CallLog {
  callId: string;
  callerId: string;
  callerName: string;
  callerAvatar: string;
  calleeId: string;
  calleeName: string;
  calleeAvatar: string;
  participantIds: string[];
  callType: CallType;
  status: CallStatus;
  durationSec: number;
  isGroup?: boolean;
  groupChatId?: string;
  groupTitle?: string;
  callerPhone?: string;
  isAnonymous?: boolean;
  hideNumber?: boolean;
  callerLabel?: string;
  createdAtMs: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type CallSignalType = 'offer' | 'answer' | 'candidate';

export interface CallSignal {
  signalId: string;
  callId: string;
  senderId: string;
  participantIds: string[];
  type: CallSignalType;
  payload: string;
  createdAtMs: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StatusUpdate {
  statusId: string;
  ownerId: string;
  authorDisplayId: string;
  authorName: string;
  authorAvatar: string;
  visibleToIds: string[];
  type: 'text' | 'image' | 'video';
  text: string;
  bgColor: string;
  mediaUrl: string;
  viewerIds: string[];
  likedBy?: string[];
  createdAtMs: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StatusViewRecord {
  viewerId: string;
  statusId: string;
  statusOwnerId: string;
  viewerName: string;
  viewerAvatar: string;
  viewedAtMs: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Channel {
  channelId: string;
  ownerId: string;
  ownerName: string;
  name: string;
  description: string;
  avatar: string;
  followerCount: number;
  lastPostText: string;
  lastPostAtMs: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ChannelFollower {
  followerId: string;
  channelId: string;
  channelOwnerId: string;
  followerName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ChannelPost {
  postId: string;
  channelId: string;
  ownerId: string;
  authorName: string;
  type: 'text' | 'image' | 'video';
  text: string;
  mediaUrl: string;
  reactionCount: number;
  createdAtMs: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Community {
  communityId: string;
  ownerId: string;
  ownerName: string;
  name: string;
  description: string;
  avatar: string;
  announcementChatId: string;
  groupChatIds: string[];
  memberIds: string[];
  adminIds?: string[];
  visibility?: CommunityVisibility;
  whoCanSend?: SendPermission;
  createdAtMs: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface BugReport {
  reportId: string;
  ownerId: string;
  reporterName: string;
  reporterEmail: string;
  category: string;
  title: string;
  description: string;
  deviceInfo: string;
  screenshotUrl: string;
  status: 'open' | 'resolved';
  createdAtMs: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type PeerActivityType = 'typing' | 'recording' | '';

export interface UserLookupProfile {
  uid: string;
  displayName: string;
  about: string;
  photoURL: string;
  username?: string;
  phone?: string;
  phoneVerified?: boolean;
  isOnline?: boolean;
  lastSeenMs?: number;
  activityChatId?: string;
  activityType?: PeerActivityType;
  activityAtMs?: number;
  isPremium?: boolean;
  showGoldenCrown?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}


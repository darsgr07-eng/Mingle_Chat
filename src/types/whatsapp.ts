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

export interface UserAccount {
  uid: string;
  email: string;
  displayName: string;
  phone: string;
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
  pinnedBy: string[];
  archivedBy: string[];
  mutedBy: string[];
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
  type: 'text' | 'image';
  text: string;
  bgColor: string;
  mediaUrl: string;
  viewerIds: string[];
  createdAtMs: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, generateId, handleFirestoreError, OperationType } from './firebase';
import type { ChatMessage, ChatThread, ContactEntry, StatusUpdate } from '../types/whatsapp';

export const MINGLE_ASSISTANT_ID = 'demo_mingle_assistant';
export const MINGLE_ASSISTANT_NAME = 'MingleWaveChat Assistant';

export const ASSETS = {
  wallpaperLight: `${import.meta.env.BASE_URL}src/assets/images/chat_wallpaper_light_1796045395844.jpg`,
  wallpaperDark: `${import.meta.env.BASE_URL}src/assets/images/chat_wallpaper_dark_1796045397487.jpg`,
  statusTravel: `${import.meta.env.BASE_URL}src/assets/images/status_travel_photo_1796045399372.jpg`,
  nexxoraHero: `${import.meta.env.BASE_URL}src/assets/images/nexxoramsd_hero_studio_1796382364499.jpg`,
  nexxoraShowcase: `${import.meta.env.BASE_URL}src/assets/images/nexxoramsd_product_showcase_1796382365971.jpg`,
  nexxoraLogo: `${import.meta.env.BASE_URL}assets/aistudio/Nexxora_Futuristic_Tech_Emblem_22e96598.png`,
};

export interface WallpaperOption {
  id: string;
  label: string;
  lightBg: string;
  darkBg: string;
  isPattern?: boolean;
}

export const WALLPAPERS: WallpaperOption[] = [
  { id: 'default', label: 'Default Doodle', lightBg: '#EFEAE2', darkBg: '#0B141A', isPattern: true },
  { id: 'emerald', label: 'Sage Mist', lightBg: '#DCEEE5', darkBg: '#0C201B' },
  { id: 'slate', label: 'Cool Slate', lightBg: '#E4EAF0', darkBg: '#121B22' },
  { id: 'sand', label: 'Warm Sand', lightBg: '#F4EDE2', darkBg: '#1F1B16' },
  { id: 'midnight', label: 'Deep Ocean', lightBg: '#DEE8F2', darkBg: '#0A1929' },
];

export const ABOUT_PRESETS = [
  'Available',
  'Busy',
  'At school',
  'At work',
  'In a meeting',
  'Ask me anything on MingleWaveChat',
  'Sleeping',
  'Battery about to die',
];

export const REACTION_EMOJIS = ['👍', '❤️', '😂', '😮', '😢', '🙏'];

export const QUICK_EMOJIS = [
  '😀', '😂', '🥹', '😍', '🤩', '😎', '🥳', '🤔',
  '👍', '👏', '🙌', '🙏', '❤️', '🔥', '✨', '🎉',
  '💯', '✅', '🚀', '☕', '📸', '🎧', '📍', '💬',
];

export const STATUS_BG_COLORS = [
  '#008069',
  '#1E3A5F',
  '#6D28D9',
  '#B45309',
  '#BE123C',
  '#0F766E',
  '#374151',
];

export async function compressImageToDataUrl(
  file: File,
  maxDimension = 640,
  quality = 0.72
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export async function ensureMingleAssistantWorkspace(
  uid: string,
  userName: string,
  existingChats: ChatThread[],
  existingContacts: ContactEntry[]
): Promise<string> {
  // Remove legacy sample contacts if any exist
  for (const c of existingContacts) {
    try {
      await deleteDoc(doc(db, 'users', uid, 'contacts', c.contactId));
    } catch {
      // Ignore cleanup errors
    }
  }

  // Remove legacy sample multi-contact chats if any exist
  const legacyChats = existingChats.filter(
    (ch) => !ch.participantIds.includes(MINGLE_ASSISTANT_ID)
  );
  for (const ch of legacyChats) {
    try {
      const msgSnap = await getDocs(collection(db, 'chats', ch.chatId, 'messages'));
      const batch = writeBatch(db);
      msgSnap.docs.forEach((d) => batch.delete(d.ref));
      batch.delete(doc(db, 'chats', ch.chatId));
      await batch.commit();
    } catch {
      // Ignore cleanup errors
    }
  }

  const existingAssistantChat = existingChats.find((ch) =>
    ch.participantIds.includes(MINGLE_ASSISTANT_ID)
  );
  if (existingAssistantChat) {
    return existingAssistantChat.chatId;
  }

  return seedInitialWorkspace(uid, userName);
}

export async function seedInitialWorkspace(
  uid: string,
  userName: string
): Promise<string> {
  const now = Date.now();
  const chatId = `chat_mingle_${uid}`;

  const welcomeText = `Hi ${userName.split(' ')[0] || 'there'}! I am MingleWaveChat Assistant. Ask me anything in Urdu, Hindi, or English — by text, photo, voice note, or live voice/video call, and I will speak the answer aloud!`;

  const assistantChat: ChatThread = {
    chatId,
    ownerId: uid,
    type: 'direct',
    title: MINGLE_ASSISTANT_NAME,
    subtitle: 'AI Voice & Q&A Assistant',
    avatar: '',
    participantIds: [uid, MINGLE_ASSISTANT_ID],
    participantNames: [userName, MINGLE_ASSISTANT_NAME],
    pinnedBy: [uid],
    archivedBy: [],
    mutedBy: [],
    lastMessageText: welcomeText,
    lastMessageSenderId: MINGLE_ASSISTANT_ID,
    lastMessageStatus: 'read',
    unreadCount: 0,
    disappearingMode: 'off',
    lastMessageAtMs: now,
  };

  const welcomeMsg: ChatMessage = {
    messageId: generateId('msg'),
    chatId,
    senderId: MINGLE_ASSISTANT_ID,
    senderName: MINGLE_ASSISTANT_NAME,
    participantIds: [uid, MINGLE_ASSISTANT_ID],
    type: 'text',
    text: welcomeText,
    mediaUrl: '',
    audioDurationSec: 0,
    replyToId: '',
    replyToSender: '',
    replyToText: '',
    reactionEmoji: '',
    starredBy: [],
    deletedFor: [],
    isDeletedForEveryone: false,
    status: 'read',
    createdAtMs: now,
  };

  const assistantStatus: StatusUpdate = {
    statusId: generateId('status'),
    ownerId: uid,
    authorDisplayId: MINGLE_ASSISTANT_ID,
    authorName: MINGLE_ASSISTANT_NAME,
    authorAvatar: '',
    visibleToIds: [uid],
    type: 'text',
    text: 'Ask MingleWaveChat Assistant anything — text, photos, voice notes, or live voice calls!',
    bgColor: '#008069',
    mediaUrl: '',
    viewerIds: [],
    createdAtMs: now,
  };

  try {
    await setDoc(doc(db, 'chats', chatId), {
      ...assistantChat,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await setDoc(doc(db, 'chats', chatId, 'messages', welcomeMsg.messageId), {
      ...welcomeMsg,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await setDoc(doc(db, 'statuses', assistantStatus.statusId), {
      ...assistantStatus,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `seed/${chatId}`);
  }

  return chatId;
}

export function formatShortTime(ms: number): string {
  if (!ms) return '';
  const date = new Date(ms);
  const now = new Date();
  const isToday =
    date.getDate() === now.getDate() &&
    date.getMonth() === now.getMonth() &&
    date.getFullYear() === now.getFullYear();

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday =
    date.getDate() === yesterday.getDate() &&
    date.getMonth() === yesterday.getMonth() &&
    date.getFullYear() === yesterday.getFullYear();

  if (isToday) {
    return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  }
  if (isYesterday) {
    return 'Yesterday';
  }
  return date.toLocaleDateString([], { day: 'numeric', month: 'short' });
}

export function formatBubbleTime(ms: number): string {
  if (!ms) return '';
  return new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

export function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

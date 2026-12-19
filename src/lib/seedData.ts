import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, generateId, handleFirestoreError, OperationType } from './firebase';
import type {
  CallLog,
  ChatMessage,
  ChatThread,
  ContactEntry,
  StatusUpdate,
} from '../types/whatsapp';

export const MINGLE_ASSISTANT_ID = 'demo_mingle_assistant';
export const MINGLE_ASSISTANT_NAME = 'MingleWaveChat Assistant';

export function isFakeDemoId(id: string): boolean {
  return Boolean(id) && id.startsWith('demo_') && id !== MINGLE_ASSISTANT_ID;
}

export function isFakeDemoChat(chat: ChatThread): boolean {
  return chat.participantIds.some((pid) => isFakeDemoId(pid));
}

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
  quality = 0.72,
  maxDataUrlLength = 190000
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const renderAt = (dim: number, q: number): string => {
          const scale = Math.min(1, dim / Math.max(img.width, img.height));
          const width = Math.max(1, Math.round(img.width * scale));
          const height = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            throw new Error('Canvas context unavailable.');
          }
          ctx.drawImage(img, 0, 0, width, height);
          return canvas.toDataURL('image/jpeg', q);
        };

        try {
          let dim = maxDimension;
          let q = quality;
          let dataUrl = renderAt(dim, q);
          while (dataUrl.length > maxDataUrlLength && (q > 0.36 || dim > 96)) {
            if (q > 0.42) {
              q = Math.max(0.36, Number((q - 0.12).toFixed(2)));
            } else {
              dim = Math.max(96, Math.round(dim * 0.72));
            }
            dataUrl = renderAt(dim, q);
          }
          resolve(dataUrl);
        } catch (err) {
          reject(err instanceof Error ? err : new Error('Failed to compress image.'));
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read file.'));
    reader.onload = () => resolve(String(reader.result));
    reader.readAsDataURL(file);
  });
}

export async function compressVideoToDataUrl(
  file: File,
  maxDataUrlLength = 760000
): Promise<string> {
  // If already small enough (Base64 is ~1.34x binary size), store directly with full audio
  if (file.size <= 540000) {
    const direct = await readFileAsDataUrl(file);
    if (direct.length <= maxDataUrlLength) {
      return direct;
    }
  }

  // Otherwise try lightweight canvas re-encode up to 12 seconds
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('Video is too large. Please pick a short clip under 500 KB.');
  }

  const objectUrl = URL.createObjectURL(file);
  let audioCtx: AudioContext | null = null;
  try {
    const video = document.createElement('video');
    video.src = objectUrl;
    video.crossOrigin = 'anonymous';
    video.playsInline = true;
    video.muted = false;
    video.volume = 1;

    await new Promise<void>((resolve, reject) => {
      video.onloadedmetadata = () => resolve();
      video.onerror = () => reject(new Error('Unsupported video format.'));
    });

    const maxDim = 420;
    const scale = Math.min(1, maxDim / Math.max(video.videoWidth || 420, video.videoHeight || 420));
    const width = Math.max(2, Math.round((video.videoWidth || 420) * scale));
    const height = Math.max(2, Math.round((video.videoHeight || 420) * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Video canvas unavailable.');

    const canvasStream = canvas.captureStream(15);
    const combinedTracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];

    // Preserve original video audio track without playing aloud during compression
    try {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        audioCtx = new AudioCtx();
        const source = audioCtx.createMediaElementSource(video);
        const dest = audioCtx.createMediaStreamDestination();
        source.connect(dest);
        dest.stream.getAudioTracks().forEach((track) => combinedTracks.push(track));
        if (audioCtx.state === 'suspended') {
          await audioCtx.resume().catch(() => undefined);
        }
      }
    } catch {
      try {
        const capVideo = video as HTMLVideoElement & {
          captureStream?: () => MediaStream;
          mozCaptureStream?: () => MediaStream;
        };
        const rawStream = capVideo.captureStream?.() || capVideo.mozCaptureStream?.();
        rawStream?.getAudioTracks().forEach((track) => combinedTracks.push(track));
        video.muted = true;
      } catch {
        video.muted = true;
      }
    }

    const stream = new MediaStream(combinedTracks);
    const hasAudio = combinedTracks.some((t) => t.kind === 'audio');
    const mimeType =
      hasAudio && MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')
        ? 'video/webm;codecs=vp8,opus'
        : MediaRecorder.isTypeSupported('video/webm;codecs=vp8')
          ? 'video/webm;codecs=vp8'
          : 'video/webm';
    const recorder = new MediaRecorder(stream, {
      mimeType,
      videoBitsPerSecond: 190000,
      ...(hasAudio ? { audioBitsPerSecond: 48000 } : {}),
    });
    const chunks: Blob[] = [];
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };

    const maxMs = Math.min(10000, Math.max(1500, (video.duration || 8) * 1000));
    let rafId = 0;

    const stopped = new Promise<Blob>((resolve) => {
      recorder.onstop = () => {
        cancelAnimationFrame(rafId);
        resolve(new Blob(chunks, { type: mimeType }));
      };
    });

    const drawLoop = () => {
      if (!video.paused && !video.ended) {
        ctx.drawImage(video, 0, 0, width, height);
        rafId = requestAnimationFrame(drawLoop);
      }
    };

    recorder.start(250);
    await video.play();
    drawLoop();

    await new Promise<void>((resolve) => {
      const timer = window.setTimeout(() => resolve(), maxMs);
      video.onended = () => {
        window.clearTimeout(timer);
        resolve();
      };
    });

    video.pause();
    if (recorder.state !== 'inactive') {
      recorder.stop();
    }

    const blob = await stopped;
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const fr = new FileReader();
      fr.onerror = () => reject(new Error('Failed to encode compressed video.'));
      fr.onload = () => resolve(String(fr.result));
      fr.readAsDataURL(blob);
    });

    if (dataUrl.length > maxDataUrlLength) {
      throw new Error('Video is too large even after compression. Please use a shorter clip.');
    }
    return dataUrl;
  } finally {
    if (audioCtx) {
      audioCtx.close().catch(() => undefined);
    }
    URL.revokeObjectURL(objectUrl);
  }
}

export async function ensureMingleAssistantWorkspace(
  uid: string,
  userName: string,
  existingChats: ChatThread[],
  existingContacts: ContactEntry[],
  existingCalls: CallLog[] = [],
  existingStatuses: StatusUpdate[] = []
): Promise<string> {
  // 1. Delete legacy fake contacts stored in /users/{uid}/contacts
  if (existingContacts.length > 0) {
    await Promise.all(
      existingContacts.map((c) =>
        deleteDoc(doc(db, 'users', uid, 'contacts', c.contactId)).catch(() => undefined)
      )
    );
  }

  // 2. Delete legacy fake demo chats (anything with demo_* other than MingleWaveChat Assistant)
  const fakeChats = existingChats.filter((ch) => isFakeDemoChat(ch));
  for (const ch of fakeChats) {
    try {
      const msgSnap = await getDocs(
        query(
          collection(db, 'chats', ch.chatId, 'messages'),
          where('participantIds', 'array-contains', uid)
        )
      );
      if (!msgSnap.empty) {
        const batch = writeBatch(db);
        msgSnap.docs.forEach((d) => batch.delete(d.ref));
        await batch.commit().catch(() => undefined);
      }
      if (ch.ownerId === uid) {
        await deleteDoc(doc(db, 'chats', ch.chatId)).catch(() => undefined);
      }
    } catch {
      // Ignore cleanup errors for non-owned legacy threads
    }
  }

  // 3. Delete legacy fake demo call logs
  const fakeCalls = existingCalls.filter(
    (c) =>
      (isFakeDemoId(c.callerId) || isFakeDemoId(c.calleeId)) &&
      (c.callerId === uid || c.calleeId === uid)
  );
  if (fakeCalls.length > 0) {
    await Promise.all(
      fakeCalls.map((c) =>
        deleteDoc(doc(db, 'calls', c.callId)).catch(() => undefined)
      )
    );
  }

  // 4. Delete legacy fake demo statuses
  const fakeStatuses = existingStatuses.filter(
    (s) => isFakeDemoId(s.authorDisplayId) && s.ownerId === uid
  );
  if (fakeStatuses.length > 0) {
    await Promise.all(
      fakeStatuses.map((s) =>
        deleteDoc(doc(db, 'statuses', s.statusId)).catch(() => undefined)
      )
    );
  }

  const existingAssistantChat = existingChats.find(
    (ch) => ch.participantIds.includes(MINGLE_ASSISTANT_ID) && !isFakeDemoChat(ch)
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

export function getResolvedChatTitle(chat: ChatThread, currentUid: string): string {
  if (chat.type === 'direct') {
    const otherIdx = chat.participantIds.findIndex((id) => id !== currentUid);
    if (otherIdx !== -1 && chat.participantNames[otherIdx]) {
      return chat.participantNames[otherIdx];
    }
  }
  return chat.title;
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

export const STATUS_TTL_MS = 24 * 60 * 60 * 1000;

export function isStatusActive(
  status: Pick<StatusUpdate, 'createdAtMs'>,
  nowMs = Date.now()
): boolean {
  return (
    typeof status.createdAtMs === 'number' &&
    status.createdAtMs > 0 &&
    nowMs - status.createdAtMs < STATUS_TTL_MS
  );
}

export function formatStatusExpiryRemaining(
  createdAtMs: number,
  nowMs = Date.now()
): string {
  const remainingMs = createdAtMs + STATUS_TTL_MS - nowMs;
  if (remainingMs <= 0) return 'Expired';
  const totalMins = Math.ceil(remainingMs / 60000);
  if (totalMins < 60) return `${totalMins}m left`;
  const hours = Math.floor(totalMins / 60);
  return `${hours}h left`;
}

export function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

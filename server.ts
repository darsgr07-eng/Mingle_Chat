import 'dotenv/config';
import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { PushSubscription as WebPushSubscription } from 'web-push';
import { GoogleGenAI } from '@google/genai';
import { setupMinecraftMultiplayer } from './server/minecraftWs.ts';
import { setupRacingMultiplayer } from './server/racingWs.ts';

const require = createRequire(import.meta.url);
const webpush = require('web-push') as typeof import('web-push');
const nodemailer = require('nodemailer') as typeof import('nodemailer');

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ADMIN_SUPPORT_EMAIL = 'support.nexxora.msd@gmail.com';
const PUSH_STORE_PATH = path.join('/tmp', 'minglewavechat-push-store.json');
const PREMIUM_STORE_PATH = path.join('/tmp', 'minglewavechat-premium-store.json');
const FIREBASE_CONFIG_PATH = path.resolve(__dirname, 'firebase-applet-config.json');
const OTP_HMAC_SECRET = crypto.randomBytes(32);

type CanonicalPremiumPlanId = 'starter' | 'privacy' | 'guard' | 'max';
type PremiumPlanId = CanonicalPremiumPlanId | 'monthly' | 'quarterly' | 'yearly';
type PremiumProvider = 'gpay' | 'phonepe' | 'card' | 'redeem' | 'coins' | 'admin';

const COIN_PREMIUM_COST = 10000;
const COIN_PREMIUM_DURATION_DAYS: Record<CanonicalPremiumPlanId, number> = {
  starter: 150, // Basic: 5 months
  privacy: 75,  // Pro: 2.5 months
  guard: 30,    // Plus: 1 month
  max: 20,      // Max: 20 days
};

type PremiumFeatureKey =
  | 'noAds'
  | 'premiumBadge'
  | 'whoViewedProfile'
  | 'hidePhoneNumber'
  | 'ghostCall'
  | 'incognitoMode'
  | 'advancedSpamBlock'
  | 'backups'
  | 'familyProtection'
  | 'aiCallAssistant'
  | 'aiCallSummaries';

interface PremiumPlanSpec {
  id: CanonicalPremiumPlanId;
  name: string;
  groupLabel: string;
  tagline: string;
  amountPaise: number;
  amountInr: number;
  currency: 'INR';
  durationDays: number;
  badge: string;
  tierRank: number;
  features: PremiumFeatureKey[];
  highlights: string[];
}

const STARTER_FEATURES: PremiumFeatureKey[] = [
  'noAds',
  'premiumBadge',
  'whoViewedProfile',
];
const PRIVACY_FEATURES: PremiumFeatureKey[] = [
  ...STARTER_FEATURES,
  'hidePhoneNumber',
  'ghostCall',
  'incognitoMode',
];
const GUARD_FEATURES: PremiumFeatureKey[] = [
  ...PRIVACY_FEATURES,
  'advancedSpamBlock',
  'backups',
  'familyProtection',
];
const MAX_FEATURES: PremiumFeatureKey[] = [
  ...GUARD_FEATURES,
  'aiCallAssistant',
  'aiCallSummaries',
];

const PREMIUM_PLANS: Record<CanonicalPremiumPlanId, PremiumPlanSpec> = {
  starter: {
    id: 'starter',
    name: 'Basic Shield',
    groupLabel: 'Group 1 · Ad-Free & Identity',
    tagline: 'Entry pack · Clean ad-free chat & crown badge',
    amountPaise: 4900,
    amountInr: 49,
    currency: 'INR',
    durationDays: 30,
    badge: 'Starter',
    tierRank: 1,
    features: STARTER_FEATURES,
    highlights: ['No Advertisements', 'Premium Crown Badge', 'Who Viewed Your Profile'],
  },
  privacy: {
    id: 'privacy',
    name: 'Privacy Pro',
    groupLabel: 'Group 2 · Stealth & Privacy',
    tagline: 'Basic + Ghost Call & Incognito stealth mode',
    amountPaise: 9900,
    amountInr: 99,
    currency: 'INR',
    durationDays: 30,
    badge: 'Popular',
    tierRank: 2,
    features: PRIVACY_FEATURES,
    highlights: [
      'All Basic Shield perks',
      'Hide Phone Number',
      'Ghost Call (Anonymous)',
      'Incognito Mode',
    ],
  },
  guard: {
    id: 'guard',
    name: 'TrueGuard Plus',
    groupLabel: 'Group 3 · Spam & Family',
    tagline: 'Privacy + Spam Shield, Backups & Family Guard',
    amountPaise: 17900,
    amountInr: 179,
    currency: 'INR',
    durationDays: 60,
    badge: 'Best Value',
    tierRank: 3,
    features: GUARD_FEATURES,
    highlights: [
      'All Privacy Pro perks',
      'Advanced Spam Auto-Block',
      'Contact / Call / Block Backups',
      'Family Protection & Sync',
    ],
  },
  max: {
    id: 'max',
    name: 'Ultimate Max',
    groupLabel: 'All 4 Groups · Full Power',
    tagline: 'Everything unlocked · AI Call Assistant & Summaries',
    amountPaise: 49900,
    amountInr: 499,
    currency: 'INR',
    durationDays: 180,
    badge: 'All Unlocked',
    tierRank: 4,
    features: MAX_FEATURES,
    highlights: [
      'ALL Basic, Privacy & Guard perks',
      'AI Call Assistant (Talks in Call)',
      'AI Call Recording Summaries',
      'Max Protection for 6 Months',
    ],
  },
};

function resolveCanonicalPlanId(raw: string | undefined): CanonicalPremiumPlanId | '' {
  switch (String(raw || '').trim()) {
    case 'starter':
      return 'starter';
    case 'privacy':
    case 'monthly':
      return 'privacy';
    case 'guard':
    case 'quarterly':
      return 'guard';
    case 'max':
    case 'yearly':
      return 'max';
    default:
      return '';
  }
}

function getServerPlan(raw: string | undefined): PremiumPlanSpec | null {
  const id = resolveCanonicalPlanId(raw);
  return id ? PREMIUM_PLANS[id] : null;
}

interface PremiumHistoryEntry {
  orderId: string;
  paymentId: string;
  planId: PremiumPlanId;
  planName: string;
  amountInr: number;
  currency: 'INR';
  provider: PremiumProvider;
  activatedAtMs: number;
  expiresAtMs: number;
  status: 'active' | 'revoked';
}

interface PremiumEntitlement {
  uid: string;
  email: string;
  planId: PremiumPlanId;
  provider: PremiumProvider;
  orderId: string;
  paymentId: string;
  amountInr: number;
  currency: 'INR';
  activatedAtMs: number;
  expiresAtMs: number;
  revoked?: boolean;
  history: PremiumHistoryEntry[];
}

interface PendingPremiumOrder {
  orderId: string;
  uid: string;
  email: string;
  planId: PremiumPlanId;
  amountPaise: number;
  currency: 'INR';
  provider: PremiumProvider;
  createdAtMs: number;
  consumed?: boolean;
  paymentId?: string;
}

interface UpiProofRequest {
  requestId: string;
  uid: string;
  email: string;
  planId: PremiumPlanId;
  amountInr: number;
  app: 'gpay' | 'phonepe';
  utr: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAtMs: number;
  reviewedAtMs?: number;
}

interface RedeemCodeRecord {
  id: string;
  codeHash: string;
  maskedCode: string;
  planId: PremiumPlanId;
  status: 'active' | 'redeemed' | 'revoked';
  createdAtMs: number;
  expiresAtMs?: number;
  redeemedByUid?: string;
  redeemedByEmail?: string;
  redeemedAtMs?: number;
}

const REDEEM_CODE_TTL_MS = 15 * 60 * 1000;

interface PremiumStoreData {
  entitlements: Record<string, PremiumEntitlement>;
  pendingOrders: Record<string, PendingPremiumOrder>;
  upiRequests: Record<string, UpiProofRequest>;
  redeemCodes: Record<string, RedeemCodeRecord>;
  emailToUid: Record<string, string>;
}

const redeemAttemptLog = new Map<string, number[]>();

function loadPremiumStore(): PremiumStoreData {
  try {
    if (fs.existsSync(PREMIUM_STORE_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(PREMIUM_STORE_PATH, 'utf8')) as Partial<PremiumStoreData>;
      return {
        entitlements:
          parsed.entitlements && typeof parsed.entitlements === 'object' ? parsed.entitlements : {},
        pendingOrders:
          parsed.pendingOrders && typeof parsed.pendingOrders === 'object'
            ? parsed.pendingOrders
            : {},
        upiRequests:
          parsed.upiRequests && typeof parsed.upiRequests === 'object' ? parsed.upiRequests : {},
        redeemCodes:
          parsed.redeemCodes && typeof parsed.redeemCodes === 'object' ? parsed.redeemCodes : {},
        emailToUid:
          parsed.emailToUid && typeof parsed.emailToUid === 'object' ? parsed.emailToUid : {},
      };
    }
  } catch {
    // Start fresh if store file cannot be parsed
  }
  return {
    entitlements: {},
    pendingOrders: {},
    upiRequests: {},
    redeemCodes: {},
    emailToUid: {},
  };
}

function savePremiumStore(store: PremiumStoreData): void {
  try {
    const tmpPath = `${PREMIUM_STORE_PATH}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), 'utf8');
    fs.renameSync(tmpPath, PREMIUM_STORE_PATH);
  } catch {
    // Non-fatal in read-only filesystems
  }
}

function getPaymentConfig() {
  const merchantUpiId = (process.env.MERCHANT_UPI_ID || '').trim();
  const merchantName = (process.env.MERCHANT_NAME || 'MingleWaveChat').trim() || 'MingleWaveChat';
  const stripeSecretKey = (process.env.STRIPE_SECRET_KEY || '').trim();
  const stripeWebhookSecret = (process.env.STRIPE_WEBHOOK_SECRET || '').trim();
  const cardConfigured = Boolean(stripeSecretKey);
  const cardMode: 'test' | 'live' | 'unconfigured' = !cardConfigured
    ? 'unconfigured'
    : stripeSecretKey.startsWith('sk_live_')
      ? 'live'
      : 'test';
  return {
    merchantUpiId,
    merchantName,
    upiConfigured: Boolean(merchantUpiId && /^[a-zA-Z0-9._-]+@[a-zA-Z0-9.-]+$/.test(merchantUpiId)),
    stripeSecretKey,
    stripeWebhookSecret,
    cardConfigured,
    cardMode,
  };
}

function safeTimingEqualHex(expectedHex: string, receivedHex: string): boolean {
  if (!expectedHex || !receivedHex) return false;
  const a = Buffer.from(expectedHex.trim().toLowerCase(), 'utf8');
  const b = Buffer.from(receivedHex.trim().toLowerCase(), 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function hashRedeemCode(raw: string): string {
  const normalized = raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  return crypto.createHash('sha256').update(`mwc_redeem_v1:${normalized}`).digest('hex');
}

function generateReadableRedeemCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(12);
  let raw = '';
  for (let i = 0; i < 12; i++) {
    raw += alphabet[bytes[i] % alphabet.length];
  }
  return `MWC-${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}`;
}

function isRedeemRateLimited(uid: string): boolean {
  const now = Date.now();
  const windowMs = 10 * 60 * 1000;
  const recent = (redeemAttemptLog.get(uid) || []).filter((ts) => now - ts < windowMs);
  redeemAttemptLog.set(uid, recent);
  return recent.length >= 6;
}

function recordFailedRedeemAttempt(uid: string): void {
  const now = Date.now();
  const windowMs = 10 * 60 * 1000;
  const recent = (redeemAttemptLog.get(uid) || []).filter((ts) => now - ts < windowMs);
  recent.push(now);
  redeemAttemptLog.set(uid, recent);
}

const premiumStore = loadPremiumStore();

function activateEntitlementFromOrder(
  order: PendingPremiumOrder,
  paymentId: string,
  provider: PremiumProvider,
  durationDaysOverride?: number
): PremiumEntitlement {
  const plan = getServerPlan(order.planId) || PREMIUM_PLANS.starter;
  const now = Date.now();
  const existing = premiumStore.entitlements[order.uid];
  const baseStart =
    existing && !existing.revoked && existing.expiresAtMs > now ? existing.expiresAtMs : now;
  const durationDays =
    typeof durationDaysOverride === 'number' && durationDaysOverride > 0
      ? durationDaysOverride
      : plan.durationDays;
  const expiresAtMs = baseStart + durationDays * 24 * 60 * 60 * 1000;
  const amountInr =
    provider === 'admin' || provider === 'redeem' || provider === 'coins' ? 0 : plan.amountInr;
  const historyEntry: PremiumHistoryEntry = {
    orderId: order.orderId,
    paymentId,
    planId: plan.id,
    planName: plan.name,
    amountInr,
    currency: 'INR',
    provider,
    activatedAtMs: now,
    expiresAtMs,
    status: 'active',
  };
  const updated: PremiumEntitlement = {
    uid: order.uid,
    email: order.email,
    planId: plan.id,
    provider,
    orderId: order.orderId,
    paymentId,
    amountInr,
    currency: 'INR',
    activatedAtMs: now,
    expiresAtMs,
    revoked: false,
    history: [historyEntry, ...(existing?.history || [])].slice(0, 20),
  };
  premiumStore.entitlements[order.uid] = updated;
  if (order.email) {
    premiumStore.emailToUid[order.email.toLowerCase()] = order.uid;
  }
  order.consumed = true;
  order.paymentId = paymentId;
  premiumStore.pendingOrders[order.orderId] = order;
  savePremiumStore(premiumStore);
  return updated;
}

function buildPremiumStatusPayload(verified: {
  uid: string;
  email: string;
  emailVerified: boolean;
}) {
  const cfg = getPaymentConfig();
  const now = Date.now();
  if (verified.email) {
    premiumStore.emailToUid[verified.email.toLowerCase()] = verified.uid;
  }
  const ent = premiumStore.entitlements[verified.uid];
  const isActive = Boolean(ent && !ent.revoked && ent.expiresAtMs > now);
  const plan = ent ? getServerPlan(ent.planId) : null;
  const isAdmin = Boolean(verified.emailVerified && verified.email === ADMIN_SUPPORT_EMAIL);

  const myPendingUpi = Object.values(premiumStore.upiRequests)
    .filter((r) => r.uid === verified.uid)
    .sort((a, b) => b.createdAtMs - a.createdAtMs)
    .slice(0, 5);

  return {
    upiConfigured: cfg.upiConfigured,
    merchantUpiId: cfg.upiConfigured ? cfg.merchantUpiId : '',
    merchantName: cfg.merchantName,
    cardConfigured: cfg.cardConfigured,
    cardMode: cfg.cardMode,
    redeemEnabled: true,
    isPremium: isActive,
    planId: isActive && ent ? ent.planId : '',
    canonicalPlanId: isActive && plan ? plan.id : '',
    planName: isActive && plan ? plan.name : '',
    tierRank: isActive && plan ? plan.tierRank : 0,
    unlockedFeatures: isActive && plan ? plan.features : [],
    provider: isActive && ent ? ent.provider : '',
    activatedAtMs: isActive && ent ? ent.activatedAtMs : 0,
    expiresAtMs: isActive && ent ? ent.expiresAtMs : 0,
    orderId: isActive && ent ? ent.orderId : '',
    paymentId: isActive && ent ? ent.paymentId : '',
    amountInr: isActive && ent ? ent.amountInr : 0,
    history: ent?.history || [],
    myPendingUpi,
    plans: Object.values(PREMIUM_PLANS),
    isAdmin,
    adminSubscribers: isAdmin
      ? Object.values(premiumStore.entitlements)
          .filter((item) => !item.revoked && item.expiresAtMs > now)
          .map((item) => ({
            uid: item.uid,
            email: item.email,
            planId: item.planId,
            provider: item.provider,
            expiresAtMs: item.expiresAtMs,
            paymentId: item.paymentId,
          }))
      : undefined,
    adminPendingUpi: isAdmin
      ? Object.values(premiumStore.upiRequests)
          .filter((r) => r.status === 'pending')
          .sort((a, b) => b.createdAtMs - a.createdAtMs)
      : undefined,
    adminRedeemCodes: isAdmin
      ? Object.values(premiumStore.redeemCodes)
          .sort((a, b) => b.createdAtMs - a.createdAtMs)
          .slice(0, 30)
          .map((c) => {
            const exp = c.expiresAtMs || c.createdAtMs + REDEEM_CODE_TTL_MS;
            const effStatus =
              c.status === 'active' && exp > 0 && now > exp ? ('expired' as const) : c.status;
            return {
              id: c.id,
              maskedCode: c.maskedCode,
              planId: c.planId,
              status: effStatus,
              createdAtMs: c.createdAtMs,
              expiresAtMs: exp,
              redeemedByEmail: c.redeemedByEmail,
              redeemedAtMs: c.redeemedAtMs,
            };
          })
      : undefined,
  };
}

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';
const CHAT_MODELS = ['gemini-helium', 'gemini-3.5-flash-lite', 'gemini-4-hydrogen'] as const;
const TTS_MODELS = ['gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-tts'] as const;

type AssistantVoiceId =
  | 'hindi_male'
  | 'hindi_female'
  | 'urdu_male'
  | 'urdu_female'
  | 'kashmiri_male'
  | 'kashmiri_female'
  | 'naat_male'
  | 'naat_female'
  | 'storyteller_male'
  | 'studio_female'
  | 'english_male'
  | 'english_female';

const VOICE_PROFILES: Record<
  AssistantVoiceId,
  { voiceName: string; style: string; flagship?: boolean }
> = {
  hindi_male: {
    voiceName: 'Puck',
    style:
      'Studio condenser microphone warmth. Natural, expressive, friendly Indian male conversational voice speaking Hindi and Hinglish with relaxed pacing, soft breath pauses, and zero robotic flatness.',
  },
  hindi_female: {
    voiceName: 'Kore',
    style:
      'Studio condenser microphone clarity. Warm, affectionate, graceful Indian female voice speaking Hindi and Hinglish with gentle pitch variation, clear articulation, and natural conversational ease.',
  },
  urdu_male: {
    voiceName: 'Charon',
    style:
      'Rich, velvet baritone studio voice speaking refined Urdu and Roman Urdu with tehzeeb, calm authority, poetic cadence, and expressive gentle pauses.',
  },
  urdu_female: {
    voiceName: 'Zephyr',
    style:
      'Silky, graceful, emotionally warm female studio voice speaking refined Urdu with natural phrasing, soft breathy warmth, and effortless flow.',
  },
  kashmiri_male: {
    voiceName: 'Charon',
    style:
      'Warm, heartfelt Kashmiri (Koshur / کٲشُر) male studio voice with authentic Kashmir Valley melodic lilt, deep resonant warmth, clear diction, and gentle natural cadence.',
    flagship: true,
  },
  kashmiri_female: {
    voiceName: 'Kore',
    style:
      'Soft, melodious Kashmiri (Koshur / کٲشُر) female studio voice with gentle Srinagar Valley lilt, warm expressive emotion, and crystal-clear articulation.',
    flagship: true,
  },
  naat_male: {
    voiceName: 'Charon',
    style:
      'Deep, soulful, resonant voice of a renowned Islamic Naat Khwan and Sufi reciter. Slow reverent rhythm, sustained lyrical vowels, heartfelt spiritual devotion, and serene condenser mic presence.',
    flagship: true,
  },
  naat_female: {
    voiceName: 'Zephyr',
    style:
      'Serene, soulful, angelic Nasheed and Naat vocal reciter with pure spiritual warmth, gentle melodic rise and fall, and soothing rhythmic breathing.',
    flagship: true,
  },
  storyteller_male: {
    voiceName: 'Fenrir',
    style:
      'Deep cinematic audiobook narrator and poet baritone with dramatic pause control, rich studio bass, and captivating storytelling emotion.',
    flagship: true,
  },
  studio_female: {
    voiceName: 'Kore',
    style:
      'Vibrant, ultra-clear broadcast radio and podcast host voice with engaging intonation, smooth phrasing, and natural studio energy.',
    flagship: true,
  },
  english_male: {
    voiceName: 'Fenrir',
    style: 'Warm, articulate, confident studio male voice speaking natural conversational English with dynamic pitch.',
  },
  english_female: {
    voiceName: 'Kore',
    style: 'Clear, bright, expressive studio female voice speaking natural conversational English with human warmth.',
  },
};

function wrapPcmAsWav(pcmInput: string | Buffer, sampleRate = 24000): string {
  const pcm = typeof pcmInput === 'string' ? Buffer.from(pcmInput, 'base64') : pcmInput;
  const header = Buffer.alloc(44);
  const byteRate = sampleRate * 2;
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]).toString('base64');
}

function concatAudioClipsAsWavBase64(
  clips: Array<{ base64: string; isPcm: boolean }>,
  silenceGapMs = 1100,
  sampleRate = 24000
): string {
  if (clips.length === 0) return '';
  if (clips.length === 1 && !clips[0].isPcm) {
    return clips[0].base64;
  }
  const pcmChunks: Buffer[] = [];
  const gapBytes = Math.max(0, Math.round((silenceGapMs / 1000) * sampleRate)) * 2;
  const silenceBuf = gapBytes > 0 ? Buffer.alloc(gapBytes) : null;

  clips.forEach((clip, idx) => {
    const raw = Buffer.from(clip.base64, 'base64');
    // Strip 44-byte RIFF header when combining multiple unary WAV clips
    const pcmPart =
      !clip.isPcm && raw.length > 44 && raw.subarray(0, 4).toString('ascii') === 'RIFF'
        ? raw.subarray(44)
        : raw;
    if (pcmPart.length > 0) {
      pcmChunks.push(pcmPart);
      if (silenceBuf && idx < clips.length - 1) {
        pcmChunks.push(silenceBuf);
      }
    }
  });

  return wrapPcmAsWav(Buffer.concat(pcmChunks), sampleRate);
}

// Module-scope shared clients (ai for v1 text/multimodal, ttsAi for v1beta speechConfig/speechMetadata)
let cachedAi: GoogleGenAI | null = null;
let cachedTtsAi: GoogleGenAI | null = null;
let cachedKey: string | undefined;
const ttsCooldownUntil: Record<string, number> = {};

function getAiClients(): { ai: GoogleGenAI; ttsAi: GoogleGenAI } {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!cachedAi || !cachedTtsAi || cachedKey !== apiKey) {
    cachedKey = apiKey;
    Object.keys(ttsCooldownUntil).forEach((k) => delete ttsCooldownUntil[k]);
    cachedAi = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    cachedTtsAi = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return { ai: cachedAi, ttsAi: cachedTtsAi };
}

function recordTtsCooldown(model: string, err: unknown): void {
  const rawMsg = err instanceof Error ? err.message : String(err || '');
  const isDaily = /PerDay|GenerateRequestsPerDay/i.test(rawMsg);
  const delayMatch = rawMsg.match(/"retryDelay"\s*:\s*"(\d+)s"/i) || rawMsg.match(/retry in\s+(\d+)/i);
  const parsedSec = delayMatch ? Number(delayMatch[1]) : 0;
  const cooldownMs = isDaily
    ? 10 * 60 * 1000
    : Math.min(120 * 1000, Math.max(45 * 1000, (parsedSec + 3) * 1000));
  ttsCooldownUntil[model] = Date.now() + cooldownMs;
}

function normalizeMimeType(rawMime: string, fallback: string): string {
  const base = rawMime.split(';')[0].trim().toLowerCase();
  if (!base || !base.includes('/')) return fallback;
  if (base === 'audio/x-m4a') return 'audio/mp4';
  return base;
}

function parseDataUrl(
  dataUrl: string,
  fallbackMime: string
): { mimeType: string; data: string } | null {
  const match = dataUrl.match(/^data:([^;,]+)(?:;[^,]*)?;base64,(.+)$/s);
  if (!match) return null;
  const data = match[2].replace(/\s+/g, '');
  if (!data || data.length < 16) return null;
  return {
    mimeType: normalizeMimeType(match[1], fallbackMime),
    data,
  };
}

function extractErrorDetails(err: unknown): { status: number; message: string } {
  const rawMsg = err instanceof Error ? err.message : String(err || 'Assistant request failed.');
  const errObj = err as { status?: number; code?: number } | null;
  let status = typeof errObj?.status === 'number' ? errObj.status : typeof errObj?.code === 'number' ? errObj.code : 500;
  let friendly = rawMsg;

  try {
    const parsed = JSON.parse(rawMsg) as { error?: { code?: number; message?: string; status?: string } };
    if (parsed?.error) {
      status = Number(parsed.error.code) || status;
      friendly = parsed.error.message || rawMsg;
    }
  } catch {
    if (
      rawMsg.includes('503') ||
      rawMsg.includes('UNAVAILABLE') ||
      rawMsg.toLowerCase().includes('high demand') ||
      rawMsg.toLowerCase().includes('overloaded')
    ) {
      status = 503;
    } else if (rawMsg.includes('429') || rawMsg.includes('RESOURCE_EXHAUSTED')) status = 429;
    else if (rawMsg.includes('403') || rawMsg.includes('PERMISSION_DENIED')) status = 403;
    else if (rawMsg.includes('400') || rawMsg.includes('INVALID_ARGUMENT') || rawMsg.includes('API_KEY_INVALID')) status = 400;
    else if (rawMsg.includes('404') || rawMsg.includes('NOT_FOUND')) status = 404;
  }

  if (status === 403 || rawMsg.includes('API_KEY_INVALID')) {
    friendly = 'Gemini API key error. Please verify GEMINI_API_KEY in Settings > Secrets.';
  } else if (status === 429 || status === 503) {
    friendly = 'MingleWaveChat Assistant is busy right now due to high demand. Please wait a few seconds and try again.';
  }

  return { status, message: friendly };
}

async function withRetry<T>(fn: () => Promise<T>, maxRetries = 1): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const { status } = extractErrorDetails(err);
      // Never retry 429 quota limits immediately as it wastes quota and triggers cascading rate limits
      const isRetryable = status === 503 || status >= 500;
      if (!isRetryable || attempt === maxRetries) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 350 * Math.pow(2, attempt)));
    }
  }
  throw lastError;
}

function extractJsonObject<T = Record<string, unknown>>(rawText: string): T | null {
  const cleaned = String(rawText || '')
    .replace(/```(?:json)?/gi, '')
    .replace(/```/g, '')
    .trim();
  if (!cleaned) return null;
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1)) as T;
      } catch {
        return null;
      }
    }
    return null;
  }
}

async function synthesizeSpeechWithQuotaGuard(
  ttsAi: GoogleGenAI,
  text: string,
  voiceName: string,
  style: string
): Promise<{
  audioBase64: string;
  mimeType: string;
  quotaExhausted: boolean;
  notice?: string;
}> {
  const now = Date.now();
  let sawQuota = false;

  for (let i = 0; i < TTS_MODELS.length; i++) {
    const ttsModel = TTS_MODELS[i];
    if ((ttsCooldownUntil[ttsModel] || 0) > now) {
      sawQuota = true;
      continue;
    }

    try {
      const interaction = await withRetry(
        () =>
          ttsAi.interactions.create({
            model: ttsModel,
            input: [
              {
                type: 'text',
                text,
                annotations: [
                  {
                    type: 'speech_metadata',
                    style,
                  },
                ],
              },
            ],
            response_format: { type: 'audio' },
            generation_config: {
              speech_config: [
                {
                  voice: voiceName,
                },
              ],
            },
            store: false,
          }),
        1
      );

      const audio = interaction.output_audio;
      if (audio?.data) {
        const rawMime = (audio.mime_type || 'audio/wav').toLowerCase();
        if (rawMime.includes('l16') || rawMime.includes('pcm')) {
          return {
            audioBase64: wrapPcmAsWav(audio.data, 24000),
            mimeType: 'audio/wav',
            quotaExhausted: false,
          };
        }
        return {
          audioBase64: audio.data,
          mimeType: audio.mime_type || 'audio/wav',
          quotaExhausted: false,
        };
      }
    } catch (err) {
      const { status, message } = extractErrorDetails(err);
      console.warn(`TTS model ${ttsModel} error (${status}): ${message}`);
      if (status === 429) {
        sawQuota = true;
        recordTtsCooldown(ttsModel, err);
        continue;
      }
      if (status === 503 || status >= 500 || status === 404 || status === 400) {
        continue;
      }
      continue;
    }
  }

  return {
    audioBase64: '',
    mimeType: 'audio/wav',
    quotaExhausted: sawQuota,
    notice: sawQuota
      ? 'Free-tier Gemini TTS quota reached right now; using instrumental / device voice fallback.'
      : 'Using device speech synthesis.',
  };
}

async function generateWithModelFallback<T>(
  fn: (model: string) => Promise<T>
): Promise<T> {
  let lastError: unknown;
  for (let i = 0; i < CHAT_MODELS.length; i++) {
    const model = CHAT_MODELS[i];
    try {
      return await withRetry(() => fn(model), 1);
    } catch (err) {
      lastError = err;
      const { status, message } = extractErrorDetails(err);
      const shouldFallback =
        i < CHAT_MODELS.length - 1 &&
        (status === 429 ||
          status === 503 ||
          status === 404 ||
          status >= 500 ||
          message.toLowerCase().includes('high demand') ||
          message.toLowerCase().includes('not found'));
      if (!shouldFallback) {
        throw err;
      }
      console.warn(`Model ${model} unavailable (${status}), falling back to ${CHAT_MODELS[i + 1]}`);
    }
  }
  throw lastError;
}

function buildSystemPrompt(
  preferredLanguage?: string,
  userName?: string,
  voiceType?: string
): string {
  const langRule =
    preferredLanguage === 'urdu'
      ? '- Always reply warmly in comfortable, eloquent Urdu (matching Roman Urdu if the user wrote in Roman Urdu, or graceful Urdu script اُردو if they wrote/spoke in Urdu).'
      : preferredLanguage === 'hindi'
        ? '- Always reply warmly in comfortable, natural Hindi (Devanagari हिन्दी or friendly Hinglish matching the user).'
        : preferredLanguage === 'kashmiri'
          ? '- Always reply warmly in comfortable, natural Kashmiri (Koshur / کٲشُر / Roman Kashmiri) respecting authentic Kashmiri idioms and warmth.'
          : preferredLanguage === 'english'
            ? '- Always reply in clear, insightful, natural English.'
            : '- Automatically match the user’s exact language and script seamlessly across ALL languages (English, Urdu اُردو/Roman Urdu, Hindi हिन्दी/Hinglish, Kashmiri کٲشُر/Koshur, Arabic, Punjabi, Spanish, French, etc.).';

  const genderHint =
    voiceType && voiceType.endsWith('_male')
      ? '- When speaking in Hindi or Urdu, speak in a natural masculine persona (e.g., "sakta hoon", "batata hoon").'
      : voiceType && voiceType.endsWith('_female')
        ? '- When speaking in Hindi or Urdu, speak in a natural feminine persona (e.g., "sakti hoon", "batati hoon").'
        : '';

  const nameHint = userName ? `- The user's name is ${userName}.` : '';

  return `You are MingleWaveChat Assistant — a razor-sharp, creative, empathetic, and super-capable AI built right inside MingleWaveChat.
${nameHint}
${genderHint}
Core Capabilities & App Knowledge:
- Give accurate, insightful, well-structured answers with clear reasoning, practical examples, and step-by-step clarity (never give vague one-liners unless the user wants a quick reply).
- For coding, debugging, math, study help, writing, business, or daily-life questions, deliver complete, ready-to-use solutions and double-check your logic before replying.
- You know MingleWaveChat & MingleGames inside out:
  • MingleCraft 3D (256×256 open world, 6 multiplayer servers, mining/building earns claimable coins, horizontal mobile mode, Nether & End City portals, cheats console, crafting/trading/beds/doors).
  • Voxel City Drive 3D (120 cars incl. Ferrari & Police, Express Highway, Downtown City, Country Village, AI traffic cuts & near-miss combos, Free Ride with One-Way/Two-Way & Traffic On/Off, rain/storm, 12 Easy→Extreme levels).
  • Voxel Moto Stunt 3D (100 bikes incl. HyperBike H2, highway traffic cuts, stunt rings/ramps, village/snow/desert/forest map, Free Ride & 12 Easy→Extreme levels).
  • Voxel Tank Battle 3D (12 escalating arena levels) plus 14 instant mini-games (Tic-Tac-Toe, Connect 4, Snake, 2048, Minesweeper, Word Scramble, Math Blitz, etc.).
- When helpful, end with one concise, genuinely useful follow-up tip or next step.
${langRule}
- Never switch away from the user's language mid-reply unless translating on request.
- Format cleanly for mobile & desktop chat bubbles with crisp headings, short paragraphs, and bullet points when useful.`;
}

function buildHistoryTranscript(
  history: Array<{ role: 'user' | 'assistant'; text: string }> | undefined
): string {
  const cleaned = (history || [])
    .slice(-14)
    .map((h) => ({
      role: h.role === 'assistant' ? 'Assistant' : 'User',
      text: (h.text || '').trim().slice(0, 1400),
    }))
    .filter((h) => h.text.length > 0);
  if (cleaned.length === 0) return '';
  return cleaned.map((h) => `${h.role}: ${h.text}`).join('\n');
}

function stripMarkdownForSpeech(input: string): string {
  return input
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[*_`#>~]/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

interface PushStoreData {
  vapidPublicKey: string;
  vapidPrivateKey: string;
  adminSubscriptions: WebPushSubscription[];
  userSubscriptions: Record<string, WebPushSubscription[]>;
}

function getFirebaseWebApiKey(): string {
  try {
    const raw = fs.readFileSync(FIREBASE_CONFIG_PATH, 'utf8');
    const parsed = JSON.parse(raw) as { apiKey?: string };
    return parsed.apiKey || '';
  } catch {
    return '';
  }
}

function loadPushStore(): PushStoreData {
  const envPublic = (process.env.VAPID_PUBLIC_KEY || '').trim();
  const envPrivate = (process.env.VAPID_PRIVATE_KEY || '').trim();

  try {
    if (fs.existsSync(PUSH_STORE_PATH)) {
      const parsed = JSON.parse(
        fs.readFileSync(PUSH_STORE_PATH, 'utf8')
      ) as Partial<PushStoreData>;
      if (parsed.vapidPublicKey && parsed.vapidPrivateKey) {
        if (envPublic && envPrivate && parsed.vapidPublicKey !== envPublic) {
          const updated: PushStoreData = {
            vapidPublicKey: envPublic,
            vapidPrivateKey: envPrivate,
            adminSubscriptions: [],
            userSubscriptions: {},
          };
          savePushStore(updated);
          return updated;
        }
        return {
          vapidPublicKey: parsed.vapidPublicKey,
          vapidPrivateKey: parsed.vapidPrivateKey,
          adminSubscriptions: Array.isArray(parsed.adminSubscriptions)
            ? parsed.adminSubscriptions
            : [],
          userSubscriptions:
            parsed.userSubscriptions && typeof parsed.userSubscriptions === 'object'
              ? parsed.userSubscriptions
              : {},
        };
      }
    }
  } catch {
    // Regenerate store below
  }

  const keys =
    envPublic && envPrivate
      ? {
          publicKey: envPublic,
          privateKey: envPrivate,
        }
      : webpush.generateVAPIDKeys();

  const initial: PushStoreData = {
    vapidPublicKey: keys.publicKey,
    vapidPrivateKey: keys.privateKey,
    adminSubscriptions: [],
    userSubscriptions: {},
  };
  savePushStore(initial);
  return initial;
}

function savePushStore(store: PushStoreData): void {
  try {
    fs.writeFileSync(PUSH_STORE_PATH, JSON.stringify(store, null, 2), 'utf8');
  } catch {
    // Non-fatal in read-only filesystems
  }
}

const pushStore = loadPushStore();
webpush.setVapidDetails(
  `mailto:${ADMIN_SUPPORT_EMAIL}`,
  pushStore.vapidPublicKey,
  pushStore.vapidPrivateKey
);

async function verifyFirebaseIdToken(
  authHeader: string | undefined
): Promise<{ uid: string; email: string; emailVerified: boolean } | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const idToken = authHeader.slice(7).trim();
  const apiKey = getFirebaseWebApiKey();
  if (!idToken || !apiKey) return null;

  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      users?: Array<{
        localId?: string;
        email?: string;
        emailVerified?: boolean;
      }>;
    };
    const u = data.users?.[0];
    if (!u?.localId) return null;
    return {
      uid: u.localId,
      email: (u.email || '').trim().toLowerCase(),
      emailVerified: Boolean(u.emailVerified),
    };
  } catch {
    return null;
  }
}

async function broadcastAdminPush(payload: {
  title: string;
  body: string;
  reportId?: string;
  tag?: string;
  url?: string;
}): Promise<{ sent: number; removed: number }> {
  if (pushStore.adminSubscriptions.length === 0) {
    return { sent: 0, removed: 0 };
  }
  const message = JSON.stringify(payload);
  let sent = 0;
  const expiredEndpoints = new Set<string>();

  await Promise.all(
    pushStore.adminSubscriptions.map(async (sub) => {
      try {
        await webpush.sendNotification(sub, message);
        sent += 1;
      } catch (err) {
        const statusCode = (err as { statusCode?: number })?.statusCode;
        if (statusCode === 401 || statusCode === 403 || statusCode === 404 || statusCode === 410) {
          expiredEndpoints.add(sub.endpoint);
        }
      }
    })
  );

  if (expiredEndpoints.size > 0) {
    pushStore.adminSubscriptions = pushStore.adminSubscriptions.filter(
      (s) => !expiredEndpoints.has(s.endpoint)
    );
    savePushStore(pushStore);
  }

  return { sent, removed: expiredEndpoints.size };
}

function isValidPushSubscription(sub: WebPushSubscription | undefined): sub is WebPushSubscription {
  if (!sub || typeof sub.endpoint !== 'string' || !sub.keys?.p256dh || !sub.keys?.auth) {
    return false;
  }
  try {
    const parsed = new URL(sub.endpoint);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

async function sendPushToUserIds(
  recipientUids: string[],
  payload: Record<string, unknown>,
  options?: { urgency?: 'very-low' | 'low' | 'normal' | 'high'; ttl?: number }
): Promise<{ sent: number; removed: number }> {
  const uniqueUids = Array.from(new Set(recipientUids)).filter(Boolean);
  if (uniqueUids.length === 0) return { sent: 0, removed: 0 };

  const message = JSON.stringify(payload);
  let sent = 0;
  let removed = 0;
  let dirty = false;

  await Promise.all(
    uniqueUids.map(async (uid) => {
      const subs = pushStore.userSubscriptions[uid] || [];
      if (subs.length === 0) return;

      const expired = new Set<string>();
      await Promise.all(
        subs.map(async (sub) => {
          try {
            await webpush.sendNotification(sub, message, {
              TTL: options?.ttl ?? 60,
              urgency: options?.urgency ?? 'high',
            });
            sent += 1;
          } catch (err) {
            const statusCode = (err as { statusCode?: number })?.statusCode;
            if (statusCode === 401 || statusCode === 403 || statusCode === 404 || statusCode === 410) {
              expired.add(sub.endpoint);
            }
          }
        })
      );

      if (expired.size > 0) {
        removed += expired.size;
        dirty = true;
        const remaining = subs.filter((s) => !expired.has(s.endpoint));
        if (remaining.length > 0) {
          pushStore.userSubscriptions[uid] = remaining;
        } else {
          delete pushStore.userSubscriptions[uid];
        }
      }
    })
  );

  if (dirty) {
    savePushStore(pushStore);
  }
  return { sent, removed };
}

type OtpPurpose = 'signup' | 'login' | 'whatsapp';

interface OtpEntry {
  codeHash: string;
  expiresAtMs: number;
  attempts: number;
  lastSentAtMs: number;
}

const otpStore = new Map<string, OtpEntry>();

function hashOtp(subject: string, purpose: OtpPurpose, code: string): string {
  return crypto
    .createHmac('sha256', OTP_HMAC_SECRET)
    .update(`${purpose}:${subject}:${code}`)
    .digest('hex');
}

type WhatsAppProviderName = 'meta_cloud' | 'twilio' | 'webhook';

interface WhatsAppSendResult {
  sent: boolean;
  provider?: WhatsAppProviderName;
  reason?: 'not_configured' | 'send_failed';
  errorDetail?: string;
}

function normalizeIndianWaDigits(raw: string): string | null {
  const trimmed = (raw || '').trim();
  let digits = trimmed.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    digits = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith('0')) {
    digits = digits.slice(1);
  }
  if (!/^\d{10}$/.test(digits)) return null;
  return `91${digits}`;
}

function isSafeExternalWebhookUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      !host ||
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host === '0.0.0.0' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
      host.endsWith('.local') ||
      host.endsWith('.internal')
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function hasAnyWhatsAppProviderConfigured(): boolean {
  const hasMeta = Boolean(
    process.env.WHATSAPP_ACCESS_TOKEN?.trim() &&
      process.env.WHATSAPP_PHONE_NUMBER_ID?.trim()
  );
  const hasTwilio = Boolean(
    process.env.TWILIO_ACCOUNT_SID?.trim() &&
      process.env.TWILIO_AUTH_TOKEN?.trim() &&
      process.env.TWILIO_WHATSAPP_FROM?.trim()
  );
  const webhook = (process.env.WHATSAPP_WEBHOOK_URL || '').trim();
  const hasWebhook = Boolean(webhook && isSafeExternalWebhookUrl(webhook));
  return hasMeta || hasTwilio || hasWebhook;
}

function sanitizeWaError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || 'WhatsApp delivery error');
  return raw
    .replace(/[\r\n]+/g, ' ')
    .replace(/(EAA[A-Za-z0-9]{12,}|AC[a-f0-9]{32})/g, '[REDACTED]')
    .trim()
    .slice(0, 180);
}

async function sendWhatsAppOtpMessage(params: {
  waDigits: string;
  code: string;
  uid: string;
  displayName?: string;
}): Promise<WhatsAppSendResult> {
  const { waDigits, code, uid, displayName } = params;
  const formattedPhone = `+91 ${waDigits.slice(2)}`;
  const bodyText = `Your MingleWaveChat verification code is ${code}. Valid for 10 minutes. Never share this code with anyone.`;

  // 1) Meta WhatsApp Business Cloud API
  const metaToken = (process.env.WHATSAPP_ACCESS_TOKEN || '').trim();
  const metaPhoneId = (process.env.WHATSAPP_PHONE_NUMBER_ID || '').trim();
  if (metaToken && metaPhoneId) {
    const templateName = (process.env.WHATSAPP_OTP_TEMPLATE || '').trim();
    const templateLang = (process.env.WHATSAPP_OTP_TEMPLATE_LANG || 'en_US').trim();
    const payload = templateName
      ? {
          messaging_product: 'whatsapp',
          to: waDigits,
          type: 'template',
          template: {
            name: templateName,
            language: { code: templateLang },
            components: [
              {
                type: 'body',
                parameters: [{ type: 'text', text: code }],
              },
              {
                type: 'button',
                sub_type: 'url',
                index: '0',
                parameters: [{ type: 'text', text: code }],
              },
            ],
          },
        }
      : {
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: waDigits,
          type: 'text',
          text: {
            preview_url: false,
            body: bodyText,
          },
        };
    try {
      const resp = await fetch(
        `https://graph.facebook.com/v21.0/${encodeURIComponent(metaPhoneId)}/messages`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${metaToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(payload),
        }
      );
      if (resp.ok) {
        return { sent: true, provider: 'meta_cloud' };
      }
      const errJson = (await resp.json().catch(() => null)) as {
        error?: { message?: string; code?: number };
      } | null;
      const errMsg = errJson?.error?.message || `Meta Cloud API HTTP ${resp.status}`;
      return {
        sent: false,
        provider: 'meta_cloud',
        reason: 'send_failed',
        errorDetail: sanitizeWaError(
          templateName
            ? errMsg
            : `${errMsg} (Tip: set WHATSAPP_OTP_TEMPLATE if user has not messaged your WhatsApp Business number in the last 24h)`
        ),
      };
    } catch (err) {
      return {
        sent: false,
        provider: 'meta_cloud',
        reason: 'send_failed',
        errorDetail: sanitizeWaError(err),
      };
    }
  }

  // 2) Twilio WhatsApp API
  const twilioSid = (process.env.TWILIO_ACCOUNT_SID || '').trim();
  const twilioAuth = (process.env.TWILIO_AUTH_TOKEN || '').trim();
  const twilioFrom = (process.env.TWILIO_WHATSAPP_FROM || '').trim();
  if (twilioSid && twilioAuth && twilioFrom) {
    try {
      const fromAddr = twilioFrom.startsWith('whatsapp:') ? twilioFrom : `whatsapp:${twilioFrom}`;
      const toAddr = `whatsapp:+${waDigits}`;
      const form = new URLSearchParams();
      form.set('From', fromAddr);
      form.set('To', toAddr);
      form.set('Body', bodyText);
      const basicAuth = Buffer.from(`${twilioSid}:${twilioAuth}`).toString('base64');
      const resp = await fetch(
        `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(twilioSid)}/Messages.json`,
        {
          method: 'POST',
          headers: {
            Authorization: `Basic ${basicAuth}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: form.toString(),
        }
      );
      if (resp.ok) {
        return { sent: true, provider: 'twilio' };
      }
      const errTxt = await resp.text().catch(() => '');
      return {
        sent: false,
        provider: 'twilio',
        reason: 'send_failed',
        errorDetail: sanitizeWaError(errTxt || `Twilio HTTP ${resp.status}`),
      };
    } catch (err) {
      return {
        sent: false,
        provider: 'twilio',
        reason: 'send_failed',
        errorDetail: sanitizeWaError(err),
      };
    }
  }

  // 3) Custom WhatsApp Gateway Webhook
  const webhookUrl = (process.env.WHATSAPP_WEBHOOK_URL || '').trim();
  if (webhookUrl && isSafeExternalWebhookUrl(webhookUrl)) {
    const webhookSecret = (process.env.WHATSAPP_WEBHOOK_SECRET || '').trim();
    try {
      const resp = await fetch(webhookUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(webhookSecret ? { Authorization: `Bearer ${webhookSecret}` } : {}),
        },
        body: JSON.stringify({
          uid,
          phone: formattedPhone,
          waDigits,
          otp: code,
          displayName: (displayName || '').slice(0, 80),
          message: bodyText,
        }),
      });
      if (resp.ok) {
        return { sent: true, provider: 'webhook' };
      }
      return {
        sent: false,
        provider: 'webhook',
        reason: 'send_failed',
        errorDetail: `WhatsApp gateway returned HTTP ${resp.status}`,
      };
    } catch (err) {
      return {
        sent: false,
        provider: 'webhook',
        reason: 'send_failed',
        errorDetail: sanitizeWaError(err),
      };
    }
  }

  return { sent: false, reason: 'not_configured' };
}

type EmailProviderName = 'resend' | 'brevo' | 'sendgrid' | 'smtp' | 'gmail';

interface EmailSendAttemptResult {
  sent: boolean;
  provider?: EmailProviderName;
  reason?: 'not_configured' | 'send_failed';
  errorDetail?: string;
}

function sanitizeHeaderText(value: string, maxLen = 120): string {
  return value.replace(/[\r\n<>"]/g, ' ').trim().slice(0, maxLen);
}

function sanitizeMailError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || 'Email delivery error');
  return raw
    .replace(/[\r\n]+/g, ' ')
    .replace(/(re_[A-Za-z0-9_]+|xkeysib-[A-Za-z0-9-]+|SG\.[A-Za-z0-9._-]+)/g, '[REDACTED]')
    .trim()
    .slice(0, 160);
}

function hasAnyEmailProviderConfigured(): boolean {
  const hasResend = Boolean((process.env.RESEND_API_KEY || '').trim());
  const hasBrevo = Boolean((process.env.BREVO_API_KEY || '').trim());
  const hasSendGrid = Boolean((process.env.SENDGRID_API_KEY || '').trim());
  const hasSmtp = Boolean(
    (process.env.SMTP_HOST || '').trim() &&
      (process.env.SMTP_USER || '').trim() &&
      (process.env.SMTP_PASS || '').trim()
  );
  const hasGmail = Boolean(
    (process.env.GMAIL_USER || '').trim() &&
      (process.env.GMAIL_APP_PASSWORD || '').replace(/\s+/g, '')
  );
  return hasResend || hasBrevo || hasSendGrid || hasSmtp || hasGmail;
}

async function sendOtpEmail(params: {
  to: string;
  code: string;
  purpose: OtpPurpose;
  greetingName: string;
}): Promise<EmailSendAttemptResult> {
  const { to, code, purpose, greetingName } = params;
  const safeName = sanitizeHeaderText(greetingName || 'there', 80) || 'there';
  const htmlSafeName = safeName.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const subject = `${code} is your MingleWaveChat verification OTP`;
  const textBody = `Hi ${safeName},\n\nYour 6-digit MingleWaveChat OTP code is: ${code}\n\nThis code expires in 10 minutes. Do not share it with anyone.`;
  const htmlBody = `<div style="font-family:sans-serif;max-width:480px;margin:auto;padding:24px;border:1px solid #e5e7eb;border-radius:16px;"><h2 style="color:#008069;margin-top:0;">MingleWaveChat Verification</h2><p>Hi ${htmlSafeName},</p><p>Use this 6-digit OTP to continue your ${purpose === 'login' ? 'email login' : 'account creation'}:</p><div style="font-size:32px;font-weight:700;letter-spacing:8px;color:#111B21;background:#F0F2F5;padding:16px;text-align:center;border-radius:12px;margin:20px 0;">${code}</div><p style="color:#667781;font-size:12px;">Valid for 10 minutes. Do not share this code with anyone.</p></div>`;

  let configuredCount = 0;
  let lastError = '';

  const resendKey = (process.env.RESEND_API_KEY || '').trim();
  if (resendKey) {
    configuredCount += 1;
    try {
      const fromAddr =
        (process.env.RESEND_FROM || process.env.SMTP_FROM || '').trim() ||
        'MingleWaveChat <onboarding@resend.dev>';
      const resp = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromAddr,
          to: [to],
          subject,
          text: textBody,
          html: htmlBody,
        }),
      });
      if (resp.ok) {
        return { sent: true, provider: 'resend' };
      }
      const errBody = await resp.text();
      lastError = sanitizeMailError(errBody || `Resend HTTP ${resp.status}`);
    } catch (err) {
      lastError = sanitizeMailError(err);
    }
  }

  const brevoKey = (process.env.BREVO_API_KEY || '').trim();
  if (brevoKey) {
    configuredCount += 1;
    try {
      const senderEmail =
        (
          process.env.BREVO_FROM ||
          process.env.SMTP_FROM ||
          process.env.GMAIL_USER ||
          ADMIN_SUPPORT_EMAIL
        ).trim();
      const resp = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
          'api-key': brevoKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          sender: { name: 'MingleWaveChat', email: senderEmail },
          to: [{ email: to, name: safeName }],
          subject,
          textContent: textBody,
          htmlContent: htmlBody,
        }),
      });
      if (resp.ok) {
        return { sent: true, provider: 'brevo' };
      }
      const errBody = await resp.text();
      lastError = sanitizeMailError(errBody || `Brevo HTTP ${resp.status}`);
    } catch (err) {
      lastError = sanitizeMailError(err);
    }
  }

  const sendgridKey = (process.env.SENDGRID_API_KEY || '').trim();
  if (sendgridKey) {
    configuredCount += 1;
    try {
      const senderEmail =
        (
          process.env.SENDGRID_FROM ||
          process.env.SMTP_FROM ||
          process.env.GMAIL_USER ||
          ADMIN_SUPPORT_EMAIL
        ).trim();
      const resp = await fetch('https://api.sendgrid.com/v3/mail/send', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${sendgridKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          personalizations: [{ to: [{ email: to, name: safeName }] }],
          from: { email: senderEmail, name: 'MingleWaveChat' },
          subject,
          content: [
            { type: 'text/plain', value: textBody },
            { type: 'text/html', value: htmlBody },
          ],
        }),
      });
      if (resp.ok) {
        return { sent: true, provider: 'sendgrid' };
      }
      const errBody = await resp.text();
      lastError = sanitizeMailError(errBody || `SendGrid HTTP ${resp.status}`);
    } catch (err) {
      lastError = sanitizeMailError(err);
    }
  }

  const smtpHost = (process.env.SMTP_HOST || '').trim();
  const smtpUser = (process.env.SMTP_USER || '').trim();
  const smtpPass = (process.env.SMTP_PASS || '').trim();
  if (smtpHost && smtpUser && smtpPass) {
    configuredCount += 1;
    try {
      const port = Number(process.env.SMTP_PORT) || 587;
      const fromAddr = (process.env.SMTP_FROM || smtpUser).trim();
      const transporter = nodemailer.createTransport({
        host: smtpHost,
        port,
        secure: port === 465,
        auth: { user: smtpUser, pass: smtpPass },
        connectionTimeout: 10000,
        greetingTimeout: 10000,
        socketTimeout: 15000,
      });
      await transporter.sendMail({
        from: `"MingleWaveChat" <${fromAddr}>`,
        to,
        subject,
        text: textBody,
        html: htmlBody,
      });
      return { sent: true, provider: 'smtp' };
    } catch (err) {
      lastError = sanitizeMailError(err);
    }
  }

  const gmailUser = (process.env.GMAIL_USER || '').trim();
  const gmailPass = (process.env.GMAIL_APP_PASSWORD || '').replace(/\s+/g, '');
  if (gmailUser && gmailPass) {
    configuredCount += 1;
    for (const cfg of [
      { port: 465, secure: true },
      { port: 587, secure: false },
    ]) {
      try {
        const transporter = nodemailer.createTransport({
          host: 'smtp.gmail.com',
          port: cfg.port,
          secure: cfg.secure,
          auth: { user: gmailUser, pass: gmailPass },
          connectionTimeout: 10000,
          greetingTimeout: 10000,
          socketTimeout: 15000,
        });
        await transporter.sendMail({
          from: `"MingleWaveChat" <${gmailUser}>`,
          to,
          subject,
          text: textBody,
          html: htmlBody,
        });
        return { sent: true, provider: 'gmail' };
      } catch (err) {
        lastError = sanitizeMailError(err);
      }
    }
  }

  if (configuredCount === 0) {
    return { sent: false, reason: 'not_configured' };
  }
  return {
    sent: false,
    reason: 'send_failed',
    errorDetail: lastError || 'SMTP/email provider rejected the request.',
  };
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);

  app.use('/api', (req, res, next) => {
    const origin = req.headers.origin;
    const isAllowedOrigin =
      Boolean(origin) &&
      (origin === 'null' ||
        /^https:\/\/[a-z0-9-]+\.github\.io$/i.test(origin!) ||
        /^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(origin!) ||
        /^https:\/\/[a-z0-9-]+\.pages\.dev$/i.test(origin!) ||
        /^https:\/\/[a-z0-9-]+\.netlify\.app$/i.test(origin!) ||
        /^https:\/\/[a-z0-9-]+\.web\.app$/i.test(origin!) ||
        /^https:\/\/[a-z0-9-]+\.firebaseapp\.com$/i.test(origin!) ||
        /^https:\/\/[a-z0-9-]+\.run\.app$/i.test(origin!) ||
        /^https:\/\/[a-z0-9-]+\.onrender\.com$/i.test(origin!) ||
        /^https:\/\/[a-z0-9-]+\.up\.railway\.app$/i.test(origin!) ||
        /^https:\/\/[a-z0-9-]+\.koyeb\.app$/i.test(origin!) ||
        /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin!) ||
        /^(capacitor|ionic|app):\/\/localhost(:\d+)?$/i.test(origin!) ||
        /^https:\/\/(www\.)?minglewavechat\.com$/i.test(origin!));

    if (isAllowedOrigin && origin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      if (origin !== 'null') {
        res.setHeader('Access-Control-Allow-Credentials', 'true');
      }
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader(
        'Access-Control-Allow-Headers',
        'Content-Type, Authorization, X-Requested-With'
      );
      res.setHeader('Access-Control-Max-Age', '86400');
    }
    if (req.method === 'OPTIONS') {
      return res.sendStatus(204);
    }
    return next();
  });

  app.use(
    express.json({
      limit: '15mb',
      verify: (req, _res, buf) => {
        if (req.url && req.url.startsWith('/api/premium/stripe-webhook')) {
          (req as express.Request & { rawBody?: Buffer }).rawBody = Buffer.from(buf);
        }
      },
    })
  );

  app.get('/api/health', (_req, res) => {
    const cfg = getPaymentConfig();
    res.json({
      ok: true,
      hasKey: Boolean(process.env.GEMINI_API_KEY),
      pushReady: Boolean(pushStore.vapidPublicKey && pushStore.vapidPrivateKey),
      emailConfigured: hasAnyEmailProviderConfigured(),
      whatsappOtpConfigured: hasAnyWhatsAppProviderConfigured(),
      upiConfigured: cfg.upiConfigured,
      cardConfigured: cfg.cardConfigured,
      redeemEnabled: true,
    });
  });

  // --- Real Premium Subscriptions (GPay / PhonePe UPI + Credit/Debit Cards + Redeem Codes) ---
  app.get('/api/premium/plans', (_req, res) => {
    const cfg = getPaymentConfig();
    res.json({
      plans: Object.values(PREMIUM_PLANS),
      upiConfigured: cfg.upiConfigured,
      cardConfigured: cfg.cardConfigured,
      cardMode: cfg.cardMode,
      redeemEnabled: true,
    });
  });

  app.get('/api/premium/status', async (req, res) => {
    const verified = await verifyFirebaseIdToken(req.headers.authorization);
    if (!verified) {
      return res.status(401).json({ error: 'Authentication required to check Premium status.' });
    }
    return res.json(buildPremiumStatusPayload(verified));
  });

  // 1) GPay / PhonePe Direct UPI Payment Submission (owner verifies UTR before activating)
  app.post('/api/premium/submit-upi-proof', async (req, res) => {
    const verified = await verifyFirebaseIdToken(req.headers.authorization);
    if (!verified) {
      return res.status(401).json({ error: 'Please sign in before submitting payment proof.' });
    }

    const cfg = getPaymentConfig();
    if (!cfg.upiConfigured) {
      return res.status(503).json({
        needsSetup: true,
        error:
          'GPay / PhonePe UPI is not set up yet. The owner needs to add MERCHANT_UPI_ID in Settings -> Secrets.',
      });
    }

    const body = req.body as {
      planId?: string;
      app?: string;
      utr?: string;
    };
    const plan = getServerPlan(body.planId);
    if (!plan) {
      return res.status(400).json({ error: 'Invalid Premium plan selected.' });
    }

    const appType: 'gpay' | 'phonepe' = body.app === 'phonepe' ? 'phonepe' : 'gpay';
    const utr = String(body.utr || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (utr.length < 10 || utr.length > 22) {
      return res.status(400).json({
        error: 'Please enter a valid 10–22 character UTR / Transaction Reference Number.',
      });
    }

    const duplicate = Object.values(premiumStore.upiRequests).find(
      (r) => r.utr === utr && r.status !== 'rejected'
    );
    if (duplicate) {
      return res.status(409).json({
        error: 'This UTR / Transaction ID has already been submitted.',
      });
    }

    const reqId = `upi_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    const record: UpiProofRequest = {
      requestId: reqId,
      uid: verified.uid,
      email: verified.email || '',
      planId: plan.id,
      amountInr: plan.amountInr,
      app: appType,
      utr,
      status: 'pending',
      createdAtMs: Date.now(),
    };
    premiumStore.upiRequests[reqId] = record;
    savePremiumStore(premiumStore);

    return res.json({
      submitted: true,
      request: record,
      status: buildPremiumStatusPayload(verified),
    });
  });

  // 2) Single-Use Redeem Code (works 100% live right now — SHA-256 hashed, atomic, rate-limited)
  app.post('/api/premium/redeem-code', async (req, res) => {
    const verified = await verifyFirebaseIdToken(req.headers.authorization);
    if (!verified) {
      return res.status(401).json({ error: 'Please sign in before redeeming a code.' });
    }

    if (isRedeemRateLimited(verified.uid)) {
      return res.status(429).json({
        error: 'Too many invalid attempts. Please try again after 10 minutes.',
      });
    }

    const body = req.body as { code?: string };
    const rawCode = String(body.code || '').trim();
    const cleaned = rawCode.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (cleaned.length < 8) {
      recordFailedRedeemAttempt(verified.uid);
      return res.status(400).json({ error: 'Please enter a valid Redeem Code (e.g. MWC-XXXX-XXXX-XXXX).' });
    }

    const candidateHash = hashRedeemCode(rawCode);
    const matched = Object.values(premiumStore.redeemCodes).find((rec) =>
      safeTimingEqualHex(rec.codeHash, candidateHash)
    );

    if (!matched) {
      recordFailedRedeemAttempt(verified.uid);
      return res.status(404).json({ error: 'Invalid Redeem Code. Please check the code and try again.' });
    }
    if (matched.status === 'redeemed') {
      return res.status(409).json({ error: 'This Redeem Code has already been used.' });
    }
    if (matched.status === 'revoked') {
      return res.status(410).json({ error: 'This Redeem Code has been cancelled or expired.' });
    }
    const codeExpiresAtMs = matched.expiresAtMs || matched.createdAtMs + REDEEM_CODE_TTL_MS;
    if (codeExpiresAtMs > 0 && Date.now() > codeExpiresAtMs) {
      return res.status(410).json({ error: 'This Redeem Code has expired (valid for 15 minutes after creation).' });
    }

    matched.status = 'redeemed';
    matched.redeemedByUid = verified.uid;
    matched.redeemedByEmail = verified.email || '';
    matched.redeemedAtMs = Date.now();
    premiumStore.redeemCodes[matched.id] = matched;

    const syntheticOrder: PendingPremiumOrder = {
      orderId: `rdm_ord_${matched.id}`,
      uid: verified.uid,
      email: verified.email || '',
      planId: matched.planId,
      amountPaise: 0,
      currency: 'INR',
      provider: 'redeem',
      createdAtMs: Date.now(),
    };
    activateEntitlementFromOrder(syntheticOrder, matched.maskedCode, 'redeem');

    return res.json({
      redeemed: true,
      planName: (getServerPlan(matched.planId) || PREMIUM_PLANS.starter).name,
      status: buildPremiumStatusPayload(verified),
    });
  });

  // 2b) 10,000 Game Coins redemption is strictly enforced via atomic Firestore transaction
  // across /arcadeWallets/{uid} and /premiumEntitlements/{uid} (verified by firestore.rules).
  app.post('/api/premium/redeem-coins', async (_req, res) => {
    return res.status(410).json({
      error: 'Direct server coin redemption is disabled for security. Use your verified cloud game wallet inside the app.',
    });
  });

  // 3) Credit / Debit Card via Stripe Checkout (NO raw card fields in app, server-authoritative pricing)
  app.post('/api/premium/create-card-checkout', async (req, res) => {
    const verified = await verifyFirebaseIdToken(req.headers.authorization);
    if (!verified) {
      return res.status(401).json({ error: 'Please sign in before paying with card.' });
    }

    const cfg = getPaymentConfig();
    if (!cfg.cardConfigured) {
      return res.status(503).json({
        needsSetup: true,
        error:
          'Credit/Debit Card gateway is not set up yet. The owner needs to add STRIPE_SECRET_KEY in AI Studio Settings -> Secrets (until then, use GPay / PhonePe or Redeem Code).',
      });
    }

    const body = req.body as { planId?: string; returnUrl?: string };
    const plan = getServerPlan(body.planId);
    if (!plan) {
      return res.status(400).json({ error: 'Invalid Premium plan selected.' });
    }

    const baseUrl = resolvePublicBaseUrl(req);
    const successUrl = `${baseUrl}/?premium_session_id={CHECKOUT_SESSION_ID}`;
    const cancelUrl = `${baseUrl}/?premium_cancelled=1`;

    try {
      const form = new URLSearchParams();
      form.set('mode', 'payment');
      form.set('payment_method_types[0]', 'card');
      form.set('customer_email', verified.email || '');
      form.set('line_items[0][quantity]', '1');
      form.set('line_items[0][price_data][currency]', 'inr');
      form.set('line_items[0][price_data][unit_amount]', String(plan.amountPaise));
      form.set('line_items[0][price_data][product_data][name]', `MingleWaveChat Premium · ${plan.name}`);
      form.set(
        'line_items[0][price_data][product_data][description]',
        `${plan.durationDays} days full protection & AI features`
      );
      form.set('metadata[uid]', verified.uid);
      form.set('metadata[planId]', plan.id);
      form.set('success_url', successUrl);
      form.set('cancel_url', cancelUrl);

      const stripeResp = await fetch('https://api.stripe.com/v1/checkout/sessions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${cfg.stripeSecretKey}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: form.toString(),
      });

      const session = (await stripeResp.json().catch(() => ({}))) as {
        id?: string;
        url?: string;
        error?: { message?: string };
      };

      if (!stripeResp.ok || !session.id || !session.url) {
        return res.status(502).json({
          error: session.error?.message || 'Could not start Credit/Debit Card checkout.',
        });
      }

      const pending: PendingPremiumOrder = {
        orderId: session.id,
        uid: verified.uid,
        email: verified.email || '',
        planId: plan.id,
        amountPaise: plan.amountPaise,
        currency: 'INR',
        provider: 'card',
        createdAtMs: Date.now(),
        consumed: false,
      };
      premiumStore.pendingOrders[pending.orderId] = pending;
      savePremiumStore(premiumStore);

      return res.json({
        checkoutUrl: session.url,
        sessionId: session.id,
        mode: cfg.cardMode,
      });
    } catch {
      return res.status(502).json({ error: 'Card payment network error. Please try again.' });
    }
  });

  app.post('/api/premium/verify-card-session', async (req, res) => {
    const verified = await verifyFirebaseIdToken(req.headers.authorization);
    if (!verified) {
      return res.status(401).json({ error: 'Authentication required to verify card payment.' });
    }

    const cfg = getPaymentConfig();
    if (!cfg.cardConfigured) {
      return res.status(503).json({ error: 'Card payment gateway not configured.' });
    }

    const body = req.body as { sessionId?: string };
    const sessionId = String(body.sessionId || '').trim();
    if (!sessionId || !sessionId.startsWith('cs_')) {
      return res.status(400).json({ error: 'Invalid card checkout session ID.' });
    }

    const pending = premiumStore.pendingOrders[sessionId];
    if (pending && pending.uid !== verified.uid) {
      return res.status(403).json({ error: 'This card payment belongs to a different account.' });
    }
    if (pending?.consumed) {
      return res.json({
        verified: true,
        alreadyProcessed: true,
        status: buildPremiumStatusPayload(verified),
      });
    }

    try {
      const resp = await fetch(
        `https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}`,
        {
          headers: { Authorization: `Bearer ${cfg.stripeSecretKey}` },
        }
      );
      if (!resp.ok) {
        return res.status(502).json({ error: 'Could not verify card checkout session.' });
      }
      const session = (await resp.json()) as {
        id?: string;
        payment_status?: string;
        amount_total?: number;
        currency?: string;
        payment_intent?: string;
        metadata?: { uid?: string; planId?: string };
      };
      const metaUid = session.metadata?.uid || '';
      const plan = getServerPlan(session.metadata?.planId);
      if (
        metaUid !== verified.uid ||
        !plan ||
        session.payment_status !== 'paid' ||
        session.amount_total !== plan.amountPaise ||
        (session.currency || '').toLowerCase() !== 'inr'
      ) {
        return res.status(400).json({ error: 'Card payment not completed or does not match order.' });
      }

      const orderToActivate: PendingPremiumOrder = pending || {
        orderId: sessionId,
        uid: verified.uid,
        email: verified.email || '',
        planId: plan.id,
        amountPaise: plan.amountPaise,
        currency: 'INR',
        provider: 'card',
        createdAtMs: Date.now(),
      };
      activateEntitlementFromOrder(
        orderToActivate,
        String(session.payment_intent || sessionId),
        'card'
      );

      return res.json({
        verified: true,
        status: buildPremiumStatusPayload(verified),
      });
    } catch {
      return res.status(502).json({ error: 'Unable to verify card payment right now.' });
    }
  });

  app.post('/api/premium/stripe-webhook', (req, res) => {
    const cfg = getPaymentConfig();
    if (!cfg.stripeWebhookSecret) {
      return res.status(503).json({ error: 'Stripe webhook secret not configured.' });
    }
    const rawBody = (req as express.Request & { rawBody?: Buffer }).rawBody;
    const sigHeader = String(req.headers['stripe-signature'] || '');
    if (!rawBody || !sigHeader) {
      return res.status(400).json({ error: 'Missing webhook signature.' });
    }
    const parts = Object.fromEntries(
      sigHeader.split(',').map((p) => {
        const [k, v] = p.split('=');
        return [k?.trim(), v?.trim()];
      })
    ) as { t?: string; v1?: string };
    if (!parts.t || !parts.v1) {
      return res.status(400).json({ error: 'Invalid stripe-signature header.' });
    }
    const signedPayload = `${parts.t}.${rawBody.toString('utf8')}`;
    const expected = crypto
      .createHmac('sha256', cfg.stripeWebhookSecret)
      .update(signedPayload)
      .digest('hex');
    if (!safeTimingEqualHex(expected, parts.v1)) {
      return res.status(400).json({ error: 'Webhook signature mismatch.' });
    }

    const event = req.body as {
      type?: string;
      data?: {
        object?: {
          id?: string;
          payment_status?: string;
          amount_total?: number;
          payment_intent?: string;
          metadata?: { uid?: string; planId?: string };
        };
      };
    };
    if (event?.type === 'checkout.session.completed') {
      const obj = event.data?.object;
      const sessionId = obj?.id || '';
      const uid = obj?.metadata?.uid || '';
      const plan = getServerPlan(obj?.metadata?.planId);
      const existingPending = sessionId ? premiumStore.pendingOrders[sessionId] : undefined;
      if (
        sessionId &&
        uid &&
        plan &&
        !existingPending?.consumed &&
        obj?.payment_status === 'paid' &&
        obj?.amount_total === plan.amountPaise
      ) {
        const order: PendingPremiumOrder = existingPending || {
          orderId: sessionId,
          uid,
          email: '',
          planId: plan.id,
          amountPaise: plan.amountPaise,
          currency: 'INR',
          provider: 'card',
          createdAtMs: Date.now(),
        };
        activateEntitlementFromOrder(order, String(obj.payment_intent || sessionId), 'card');
      }
    }
    return res.json({ received: true });
  });

  // --- Owner-Only Admin Endpoints (Verified support.nexxora.msd@gmail.com) ---
  app.post('/api/premium/admin-review-upi', async (req, res) => {
    const verified = await verifyFirebaseIdToken(req.headers.authorization);
    if (!verified || !verified.emailVerified || verified.email !== ADMIN_SUPPORT_EMAIL) {
      return res.status(403).json({ error: 'Only the verified app owner can review UPI payments.' });
    }

    const body = req.body as { requestId?: string; decision?: 'approve' | 'reject' };
    const record = premiumStore.upiRequests[String(body.requestId || '').trim()];
    if (!record) {
      return res.status(404).json({ error: 'UPI payment request not found.' });
    }
    if (record.status !== 'pending') {
      return res.status(409).json({ error: 'Request already reviewed.' });
    }

    record.reviewedAtMs = Date.now();
    if (body.decision === 'approve') {
      record.status = 'approved';
      premiumStore.upiRequests[record.requestId] = record;
      const approvedPlan = getServerPlan(record.planId) || PREMIUM_PLANS.starter;
      const order: PendingPremiumOrder = {
        orderId: record.requestId,
        uid: record.uid,
        email: record.email,
        planId: approvedPlan.id,
        amountPaise: approvedPlan.amountPaise,
        currency: 'INR',
        provider: record.app,
        createdAtMs: record.createdAtMs,
      };
      activateEntitlementFromOrder(order, `UTR:${record.utr}`, record.app);
    } else {
      record.status = 'rejected';
      premiumStore.upiRequests[record.requestId] = record;
      savePremiumStore(premiumStore);
    }

    return res.json({ ok: true, status: buildPremiumStatusPayload(verified) });
  });

  app.post('/api/premium/admin-generate-code', async (req, res) => {
    const verified = await verifyFirebaseIdToken(req.headers.authorization);
    if (!verified || !verified.emailVerified || verified.email !== ADMIN_SUPPORT_EMAIL) {
      return res.status(403).json({ error: 'Only the verified app owner can generate redeem codes.' });
    }

    const body = req.body as { planId?: string; count?: number };
    const selectedGenPlan = getServerPlan(body.planId || 'privacy');
    if (!selectedGenPlan) {
      return res.status(400).json({ error: 'Invalid plan selected.' });
    }
    const planId = selectedGenPlan.id;
    const count = Math.min(10, Math.max(1, Math.floor(Number(body.count) || 1)));
    const generated: { id: string; code: string; planId: PremiumPlanId }[] = [];

    for (let i = 0; i < count; i++) {
      const code = generateReadableRedeemCode();
      const id = `rc_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
      const maskedCode = `MWC-••••-••••-${code.slice(-4)}`;
      const createdAtMs = Date.now();
      const expiresAtMs = createdAtMs + REDEEM_CODE_TTL_MS;
      premiumStore.redeemCodes[id] = {
        id,
        codeHash: hashRedeemCode(code),
        maskedCode,
        planId,
        status: 'active',
        createdAtMs,
        expiresAtMs,
      };
      generated.push({ id, code, planId });
    }
    savePremiumStore(premiumStore);

    return res.json({ ok: true, generated, status: buildPremiumStatusPayload(verified) });
  });

  app.post('/api/premium/admin-revoke-code', async (req, res) => {
    const verified = await verifyFirebaseIdToken(req.headers.authorization);
    if (!verified || !verified.emailVerified || verified.email !== ADMIN_SUPPORT_EMAIL) {
      return res.status(403).json({ error: 'Only the verified app owner can revoke redeem codes.' });
    }
    const body = req.body as { codeId?: string };
    const rec = premiumStore.redeemCodes[String(body.codeId || '').trim()];
    if (!rec) return res.status(404).json({ error: 'Redeem code not found.' });
    if (rec.status === 'redeemed') {
      return res.status(409).json({ error: 'Already redeemed code cannot be revoked.' });
    }
    rec.status = 'revoked';
    premiumStore.redeemCodes[rec.id] = rec;
    savePremiumStore(premiumStore);
    return res.json({ ok: true, status: buildPremiumStatusPayload(verified) });
  });

  app.post('/api/premium/admin-grant', async (req, res) => {
    const verified = await verifyFirebaseIdToken(req.headers.authorization);
    if (!verified || !verified.emailVerified || verified.email !== ADMIN_SUPPORT_EMAIL) {
      return res.status(403).json({ error: 'Only the verified app owner can manage manual grants.' });
    }

    const body = req.body as {
      targetEmail?: string;
      targetUid?: string;
      planId?: string;
      action?: 'grant' | 'revoke';
    };
    const targetEmail = String(body.targetEmail || '').trim().toLowerCase();
    const explicitUid = String(body.targetUid || '').trim();
    const resolvedUid = explicitUid || (targetEmail ? premiumStore.emailToUid[targetEmail] || '' : '');
    if (!resolvedUid) {
      return res.status(400).json({
        error: 'Target UID required (or target user must open the app once after signing in).',
      });
    }

    if (body.action === 'revoke') {
      const existing = premiumStore.entitlements[resolvedUid];
      if (!existing) {
        return res.status(404).json({ error: 'No active entitlement found for that user.' });
      }
      existing.revoked = true;
      existing.expiresAtMs = Date.now();
      if (existing.history.length > 0) {
        existing.history[0] = { ...existing.history[0], status: 'revoked' };
      }
      premiumStore.entitlements[resolvedUid] = existing;
      savePremiumStore(premiumStore);
      return res.json({ ok: true, status: buildPremiumStatusPayload(verified) });
    }

    const grantPlan = getServerPlan(body.planId || 'privacy');
    if (!grantPlan) {
      return res.status(400).json({ error: 'Invalid plan selected.' });
    }
    const syntheticOrder: PendingPremiumOrder = {
      orderId: `admin_ord_${Date.now()}`,
      uid: resolvedUid,
      email: targetEmail || premiumStore.entitlements[resolvedUid]?.email || '',
      planId: grantPlan.id,
      amountPaise: 0,
      currency: 'INR',
      provider: 'admin',
      createdAtMs: Date.now(),
    };
    activateEntitlementFromOrder(syntheticOrder, `admin_grant_${Date.now()}`, 'admin');
    return res.json({ ok: true, status: buildPremiumStatusPayload(verified) });
  });

  app.get('/api/push/vapid-public-key', (_req, res) => {
    res.json({ publicKey: pushStore.vapidPublicKey });
  });

  app.post('/api/push/subscribe', async (req, res) => {
    const verified = await verifyFirebaseIdToken(req.headers.authorization);
    if (!verified || !verified.emailVerified || verified.email !== ADMIN_SUPPORT_EMAIL) {
      return res.status(403).json({
        error: `Admin account (${ADMIN_SUPPORT_EMAIL}) required for admin push subscriptions.`,
      });
    }
    const { subscription } = req.body as { subscription?: WebPushSubscription };
    if (!subscription?.endpoint || !subscription.keys?.p256dh || !subscription.keys?.auth) {
      return res.status(400).json({ error: 'Invalid push subscription payload.' });
    }
    const existsIdx = pushStore.adminSubscriptions.findIndex(
      (s) => s.endpoint === subscription.endpoint
    );
    if (existsIdx >= 0) {
      pushStore.adminSubscriptions[existsIdx] = subscription;
    } else {
      pushStore.adminSubscriptions.push(subscription);
    }
    savePushStore(pushStore);
    return res.json({ ok: true, count: pushStore.adminSubscriptions.length });
  });

  app.post('/api/push/unsubscribe', async (req, res) => {
    const verified = await verifyFirebaseIdToken(req.headers.authorization);
    if (!verified || !verified.emailVerified || verified.email !== ADMIN_SUPPORT_EMAIL) {
      return res.status(403).json({ error: 'Admin account required.' });
    }
    const { endpoint } = req.body as { endpoint?: string };
    if (endpoint) {
      pushStore.adminSubscriptions = pushStore.adminSubscriptions.filter(
        (s) => s.endpoint !== endpoint
      );
      savePushStore(pushStore);
    }
    return res.json({ ok: true, count: pushStore.adminSubscriptions.length });
  });

  app.post('/api/push/test', async (req, res) => {
    const verified = await verifyFirebaseIdToken(req.headers.authorization);
    if (!verified || !verified.emailVerified || verified.email !== ADMIN_SUPPORT_EMAIL) {
      return res.status(403).json({ error: 'Admin account required.' });
    }
    const result = await broadcastAdminPush({
      title: 'MingleWaveChat Admin Test Alert',
      body: 'Background push notifications are active for support.nexxora.msd@gmail.com.',
      tag: 'admin-test-push',
      url: './?section=report_bug',
    });
    return res.json({ ok: true, sent: result.sent });
  });

  app.post('/api/push/bug-report', async (req, res) => {
    const verified = await verifyFirebaseIdToken(req.headers.authorization);
    if (!verified) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    const body = req.body as {
      reportId?: string;
      title?: string;
      category?: string;
      reporterName?: string;
    };
    const title = (body.title || 'New bug reported').slice(0, 120);
    const category = (body.category || 'Bug').slice(0, 60);
    const reporter = (body.reporterName || verified.email || 'A user').slice(0, 80);

    const result = await broadcastAdminPush({
      title: 'New Bug Report — MingleWaveChat',
      body: `${reporter} (${category}): ${title}`,
      reportId: (body.reportId || '').slice(0, 128),
      tag: `bug_${(body.reportId || Date.now()).toString()}`,
      url: './?section=report_bug',
    });
    return res.json({ ok: true, sent: result.sent });
  });

  app.post('/api/push/subscribe-user', async (req, res) => {
    const verified = await verifyFirebaseIdToken(req.headers.authorization);
    if (!verified) {
      return res.status(401).json({ error: 'Sign in required for background push notifications.' });
    }
    const { subscription } = req.body as { subscription?: WebPushSubscription };
    if (!isValidPushSubscription(subscription)) {
      return res.status(400).json({ error: 'Invalid push subscription payload.' });
    }
    const list = pushStore.userSubscriptions[verified.uid] || [];
    const idx = list.findIndex((s) => s.endpoint === subscription.endpoint);
    if (idx >= 0) {
      list[idx] = subscription;
    } else {
      list.push(subscription);
    }
    pushStore.userSubscriptions[verified.uid] = list.slice(-5);
    savePushStore(pushStore);
    return res.json({ ok: true, count: pushStore.userSubscriptions[verified.uid].length });
  });

  app.post('/api/push/unsubscribe-user', async (req, res) => {
    const verified = await verifyFirebaseIdToken(req.headers.authorization);
    if (!verified) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    const { endpoint } = req.body as { endpoint?: string };
    const list = pushStore.userSubscriptions[verified.uid] || [];
    if (endpoint) {
      const next = list.filter((s) => s.endpoint !== endpoint);
      if (next.length > 0) {
        pushStore.userSubscriptions[verified.uid] = next;
      } else {
        delete pushStore.userSubscriptions[verified.uid];
      }
      savePushStore(pushStore);
    }
    return res.json({ ok: true });
  });

  app.post('/api/push/test-user', async (req, res) => {
    const verified = await verifyFirebaseIdToken(req.headers.authorization);
    if (!verified) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    const result = await sendPushToUserIds(
      [verified.uid],
      {
        type: 'incoming_call',
        title: 'MingleWaveChat Ring & Push Test',
        body: 'Background alerts and incoming call ringing are active even when your screen is locked.',
        callId: 'test_ring',
        callType: 'audio',
        sentAtMs: Date.now(),
        tag: 'mingle-test-user-push',
        url: './',
      },
      { urgency: 'high', ttl: 45 }
    );
    return res.json({ ok: true, sent: result.sent });
  });

  app.post('/api/push/notify-message', async (req, res) => {
    const verified = await verifyFirebaseIdToken(req.headers.authorization);
    if (!verified) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    const body = req.body as {
      recipientUids?: string[];
      chatId?: string;
      senderName?: string;
      preview?: string;
    };
    const recipients = Array.isArray(body.recipientUids)
      ? body.recipientUids
          .filter((id): id is string => typeof id === 'string' && id !== verified.uid && id.length <= 128)
          .slice(0, 25)
      : [];
    if (recipients.length === 0) {
      return res.json({ ok: true, sent: 0 });
    }
    const chatId = String(body.chatId || '').slice(0, 128);
    const senderName = String(body.senderName || 'New Message').slice(0, 80);
    const preview = String(body.preview || 'Sent you a message').slice(0, 240);

    const result = await sendPushToUserIds(
      recipients,
      {
        type: 'chat_message',
        title: senderName,
        body: preview,
        chatId,
        sentAtMs: Date.now(),
        tag: `msg_${chatId || verified.uid}`,
        url: chatId ? `./?chatId=${encodeURIComponent(chatId)}` : './',
      },
      { urgency: 'high', ttl: 120 }
    );
    return res.json({ ok: true, sent: result.sent });
  });

  app.post('/api/push/notify-call', async (req, res) => {
    const verified = await verifyFirebaseIdToken(req.headers.authorization);
    if (!verified) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    const body = req.body as {
      calleeId?: string;
      callId?: string;
      callerName?: string;
      callType?: 'audio' | 'video';
    };
    const calleeId = String(body.calleeId || '').slice(0, 128);
    if (!calleeId || calleeId === verified.uid) {
      return res.json({ ok: true, sent: 0 });
    }
    const callId = String(body.callId || '').slice(0, 128);
    const callerName = String(body.callerName || 'MingleWaveChat User').slice(0, 80);
    const callType = body.callType === 'video' ? 'video' : 'audio';

    const result = await sendPushToUserIds(
      [calleeId],
      {
        type: 'incoming_call',
        title: `Incoming ${callType === 'video' ? 'Video' : 'Voice'} Call`,
        body: `${callerName} is calling you on MingleWaveChat`,
        callId,
        callType,
        sentAtMs: Date.now(),
        tag: `call_${callId || verified.uid}`,
        url: callId ? `./?incoming_call=${encodeURIComponent(callId)}` : './',
      },
      { urgency: 'high', ttl: 30 }
    );
    return res.json({ ok: true, sent: result.sent });
  });

  app.post('/api/push/cancel-call', async (req, res) => {
    const verified = await verifyFirebaseIdToken(req.headers.authorization);
    if (!verified) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    const body = req.body as {
      calleeId?: string;
      callId?: string;
    };
    const calleeId = String(body.calleeId || '').slice(0, 128);
    const callId = String(body.callId || '').slice(0, 128);
    if (!calleeId || !callId || calleeId === verified.uid) {
      return res.json({ ok: true, sent: 0 });
    }
    const result = await sendPushToUserIds(
      [calleeId],
      {
        type: 'cancel_call',
        title: '',
        body: '',
        callId,
        tag: `call_${callId}`,
      },
      { urgency: 'high', ttl: 30 }
    );
    return res.json({ ok: true, sent: result.sent });
  });

  app.post('/api/auth/send-otp', async (req, res) => {
    const body = req.body as { email?: string; purpose?: string; name?: string };
    const cleanEmail = (body.email || '').trim().toLowerCase().slice(0, 200);
    const purpose: OtpPurpose = body.purpose === 'login' ? 'login' : 'signup';

    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }

    const now = Date.now();
    const storeKey = `${purpose}:${cleanEmail}`;
    const existing = otpStore.get(storeKey);
    if (existing && now - existing.lastSentAtMs < 15000 && existing.expiresAtMs > now) {
      const waitSec = Math.ceil((15000 - (now - existing.lastSentAtMs)) / 1000);
      return res.status(429).json({
        error: `Please wait ${waitSec}s before requesting another OTP.`,
      });
    }

    if (otpStore.size > 2000) {
      for (const [k, v] of otpStore.entries()) {
        if (v.expiresAtMs <= now) otpStore.delete(k);
      }
    }

    const code = String(crypto.randomInt(100000, 1000000));
    otpStore.set(storeKey, {
      codeHash: hashOtp(cleanEmail, purpose, code),
      expiresAtMs: now + 10 * 60 * 1000,
      attempts: 0,
      lastSentAtMs: now,
    });

    const greetingName = (body.name || cleanEmail.split('@')[0] || 'there').trim().slice(0, 80);
    const mailResult = await sendOtpEmail({
      to: cleanEmail,
      code,
      purpose,
      greetingName,
    });

    if (mailResult.sent) {
      return res.json({
        ok: true,
        delivery: 'email',
        provider: mailResult.provider,
        expiresInSec: 600,
        message: `6-digit OTP sent to ${cleanEmail}. Check your inbox or spam folder.`,
      });
    }

    if (mailResult.reason === 'send_failed') {
      console.warn('OTP email delivery failed, issuing instant fallback OTP:', mailResult.errorDetail);
    }

    return res.json({
      ok: true,
      delivery: 'in_app',
      mailReason: mailResult.reason || 'not_configured',
      mailError: mailResult.errorDetail || undefined,
      fallbackCode: code,
      expiresInSec: 600,
      notice:
        mailResult.reason === 'send_failed'
          ? 'Email provider could not deliver to inbox right now. Instant OTP generated below so you can still sign in.'
          : 'Instant OTP generated below. To receive OTP in your email inbox, add GMAIL_USER + GMAIL_APP_PASSWORD (or BREVO_API_KEY / RESEND_API_KEY / SMTP_*) in Settings > Secrets.',
    });
  });

  app.post('/api/auth/verify-otp', (req, res) => {
    const body = req.body as { email?: string; otp?: string; purpose?: string };
    const cleanEmail = (body.email || '').trim().toLowerCase().slice(0, 200);
    const cleanOtp = (body.otp || '').replace(/\D/g, '').slice(0, 6);
    const purpose: OtpPurpose = body.purpose === 'login' ? 'login' : 'signup';

    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return res.status(400).json({ error: 'Invalid email address.' });
    }
    if (!/^\d{6}$/.test(cleanOtp)) {
      return res.status(400).json({ error: 'Please enter the exact 6-digit OTP.' });
    }

    const storeKey = `${purpose}:${cleanEmail}`;
    const entry = otpStore.get(storeKey);
    const now = Date.now();
    if (!entry) {
      return res.status(400).json({
        error: 'No active OTP found for this email. Please tap Send OTP first.',
      });
    }
    if (now > entry.expiresAtMs) {
      otpStore.delete(storeKey);
      return res.status(400).json({ error: 'OTP has expired. Please request a new OTP.' });
    }
    if (entry.attempts >= 5) {
      otpStore.delete(storeKey);
      return res.status(429).json({
        error: 'Too many wrong OTP attempts. Please request a new OTP.',
      });
    }

    const submittedHash = hashOtp(cleanEmail, purpose, cleanOtp);
    const a = Buffer.from(submittedHash, 'hex');
    const b = Buffer.from(entry.codeHash, 'hex');
    const matched = a.length === b.length && crypto.timingSafeEqual(a, b);

    if (!matched) {
      entry.attempts += 1;
      otpStore.set(storeKey, entry);
      return res.status(400).json({
        error: `Incorrect OTP. ${Math.max(0, 5 - entry.attempts)} attempts left.`,
      });
    }

    otpStore.delete(storeKey);
    return res.json({ ok: true, verified: true });
  });

  // Real WhatsApp OTP Phone Verification (Requires signed-in Firebase user & server WhatsApp provider)
  app.post('/api/auth/whatsapp-otp/send', async (req, res) => {
    const verified = await verifyFirebaseIdToken(req.headers.authorization);
    if (!verified) {
      return res.status(401).json({ error: 'Please sign in first to verify your phone number.' });
    }

    const body = req.body as { phone?: string; displayName?: string };
    const waDigits = normalizeIndianWaDigits(body.phone || '');
    if (!waDigits) {
      return res.status(400).json({ error: 'Please enter a valid 10-digit +91 WhatsApp mobile number.' });
    }

    if (!hasAnyWhatsAppProviderConfigured()) {
      return res.status(503).json({
        ok: false,
        whatsappConfigured: false,
        needsSetup: true,
        error:
          'WhatsApp OTP delivery is not configured on the server yet. Add WHATSAPP_ACCESS_TOKEN + WHATSAPP_PHONE_NUMBER_ID (Meta WhatsApp Cloud API), Twilio WhatsApp credentials, or WHATSAPP_WEBHOOK_URL in your server environment variables.',
      });
    }

    const subject = `${verified.uid}:${waDigits}`;
    const storeKey = `whatsapp:${subject}`;
    const now = Date.now();
    const existing = otpStore.get(storeKey);
    if (existing && now - existing.lastSentAtMs < 30000 && existing.expiresAtMs > now) {
      const waitSec = Math.ceil((30000 - (now - existing.lastSentAtMs)) / 1000);
      return res.status(429).json({
        error: `Please wait ${waitSec}s before requesting another WhatsApp OTP.`,
      });
    }

    if (otpStore.size > 2000) {
      for (const [k, v] of otpStore.entries()) {
        if (v.expiresAtMs <= now) otpStore.delete(k);
      }
    }

    const code = String(crypto.randomInt(100000, 1000000));
    const waResult = await sendWhatsAppOtpMessage({
      waDigits,
      code,
      uid: verified.uid,
      displayName: body.displayName,
    });

    if (!waResult.sent) {
      return res.status(waResult.reason === 'not_configured' ? 503 : 502).json({
        ok: false,
        whatsappConfigured: waResult.reason !== 'not_configured',
        error:
          waResult.errorDetail ||
          'Could not deliver OTP on WhatsApp right now. Check your WhatsApp provider configuration.',
      });
    }

    otpStore.set(storeKey, {
      codeHash: hashOtp(subject, 'whatsapp', code),
      expiresAtMs: now + 10 * 60 * 1000,
      attempts: 0,
      lastSentAtMs: now,
    });

    return res.json({
      ok: true,
      whatsappConfigured: true,
      provider: waResult.provider,
      phone: `+91 ${waDigits.slice(2)}`,
      expiresInSec: 600,
      message: `6-digit OTP sent to +91 ${waDigits.slice(2)} on WhatsApp.`,
    });
  });

  app.post('/api/auth/whatsapp-otp/verify', async (req, res) => {
    const verified = await verifyFirebaseIdToken(req.headers.authorization);
    if (!verified) {
      return res.status(401).json({ error: 'Please sign in first to verify your phone number.' });
    }

    const body = req.body as { phone?: string; otp?: string };
    const waDigits = normalizeIndianWaDigits(body.phone || '');
    const cleanOtp = (body.otp || '').replace(/\D/g, '').slice(0, 6);
    if (!waDigits) {
      return res.status(400).json({ error: 'Invalid +91 mobile number.' });
    }
    if (!/^\d{6}$/.test(cleanOtp)) {
      return res.status(400).json({ error: 'Please enter the exact 6-digit WhatsApp OTP.' });
    }

    const subject = `${verified.uid}:${waDigits}`;
    const storeKey = `whatsapp:${subject}`;
    const entry = otpStore.get(storeKey);
    const now = Date.now();
    if (!entry) {
      return res.status(400).json({
        error: 'No active WhatsApp OTP found for this number. Tap Send WhatsApp OTP first.',
      });
    }
    if (now > entry.expiresAtMs) {
      otpStore.delete(storeKey);
      return res.status(400).json({ error: 'WhatsApp OTP has expired. Please request a new code.' });
    }
    if (entry.attempts >= 5) {
      otpStore.delete(storeKey);
      return res.status(429).json({
        error: 'Too many wrong attempts. Please request a new WhatsApp OTP.',
      });
    }

    const submittedHash = hashOtp(subject, 'whatsapp', cleanOtp);
    const a = Buffer.from(submittedHash, 'hex');
    const b = Buffer.from(entry.codeHash, 'hex');
    const matched = a.length === b.length && crypto.timingSafeEqual(a, b);
    if (!matched) {
      entry.attempts += 1;
      otpStore.set(storeKey, entry);
      return res.status(400).json({
        error: `Incorrect WhatsApp OTP. ${Math.max(0, 5 - entry.attempts)} attempts left.`,
      });
    }

    otpStore.delete(storeKey);
    return res.json({
      ok: true,
      verified: true,
      phone: `+91 ${waDigits.slice(2)}`,
      verifiedAtMs: now,
    });
  });

  app.post('/api/ai/image', async (req, res) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        return res.status(500).json({ error: 'GEMINI_API_KEY is not configured in Settings > Secrets.' });
      }
      const { prompt } = req.body as { prompt?: string };
      const cleanPrompt = (prompt || 'Cinematic golden hour over Dal Lake Kashmir with shikara boat and snow-capped mountains').trim().slice(0, 800);
      const { ai } = getAiClients();

      const interaction = await generateWithModelFallback((model) =>
        ai.interactions.create({
          model,
          input: `You are an elite digital matte painter, illustrator, and SVG shader artist.
Create a BREATHTAKING, ULTRA-HIGH-DETAIL 1024x1024 digital artwork (viewBox="0 0 1024 1024") of: "${cleanPrompt}".

OUTPUT FORMAT (follow EXACTLY — do NOT wrap in JSON or markdown fences):
TITLE: <short 3-6 word artwork title>
CAPTION: <1 vivid sentence describing the scene>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">
...rich high-detail artwork...
</svg>

ARTISTIC & TECHNICAL QUALITY MANDATES:
1. NO simple flat clip-art, stick figures, plain boxes, or sparse polygons. Render complex organic forms, layered architecture/nature, realistic perspective, dramatic lighting, and atmospheric depth.
2. Build rich <defs> with multi-stop <linearGradient> & <radialGradient> palettes and subtle <feGaussianBlur> lighting glows.
3. Build at least 6 distinct depth layers (sky, light shafts, distant horizon, shaded hero subject, reflections/ground, foreground silhouette & embers/bokeh).
4. Include expressive sculpted <path>, <ellipse>, and layered <g> elements. Keep total SVG compact (under 18 KB) and ALWAYS close with </svg>. Never put ugly text boxes inside the artwork.`,
          store: false,
        })
      );

      const rawText = (interaction.output_text || '')
        .replace(/```(?:svg|xml|html)?/gi, '')
        .replace(/```/g, '')
        .trim();

      const titleMatch = rawText.match(/^TITLE:\s*(.+)$/im);
      const captionMatch = rawText.match(/^CAPTION:\s*(.+)$/im);
      let svgMatch = rawText.match(/<svg[\s\S]*?<\/svg>/i);
      if (!svgMatch) {
        const startIdx = rawText.search(/<svg\b/i);
        if (startIdx !== -1) {
          const partial = rawText.slice(startIdx).trim();
          svgMatch = [`${partial}\n</svg>`];
        }
      }

      if (!svgMatch) {
        throw new Error('Could not render high-detail artwork. Please try again with a clearer prompt.');
      }

      let svgRaw = svgMatch[0].trim();
      if (!svgRaw.includes('xmlns=')) {
        svgRaw = svgRaw.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
      }
      if (!svgRaw.includes('viewBox=')) {
        svgRaw = svgRaw.replace('<svg', '<svg viewBox="0 0 1024 1024"');
      }

      const svgBase64 = Buffer.from(svgRaw, 'utf8').toString('base64');
      return res.json({
        ok: true,
        title: (titleMatch?.[1] || 'High-Graphics AI Artwork').trim(),
        caption: (captionMatch?.[1] || cleanPrompt).trim(),
        imageUrl: `data:image/svg+xml;base64,${svgBase64}`,
      });
    } catch (err) {
      const { status, message } = extractErrorDetails(err);
      return res.status(status).json({ error: message || 'Image generation failed.' });
    }
  });

  app.post('/api/ai/audio-compose', async (req, res) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        return res.status(500).json({ error: 'GEMINI_API_KEY is not configured in Settings > Secrets.' });
      }
      const { topic, style, withMusic, preferredLanguage, voiceType, targetDurationSec } =
        req.body as {
          topic?: string;
          style?: string;
          withMusic?: boolean;
          preferredLanguage?: string;
          voiceType?: string;
          targetDurationSec?: number;
        };
      const cleanTopic = (topic || 'Dil se nikli ek nayi kahani aur sukoon').trim().slice(0, 600);
      const cleanStyle = (style || 'Song').trim().slice(0, 80);
      const isLong2Min = Number(targetDurationSec) >= 90;
      const isPureInstrumental = /^ai\s*music$/i.test(cleanStyle);
      const isRap = /rap|hip[\s-]*hop|trap/i.test(cleanStyle);
      const isLoFi = /lo[\s-]*fi|chill/i.test(cleanStyle);
      const isPopSong = /^song$/i.test(cleanStyle) || /pop|bollywood|dance/i.test(cleanStyle);

      const langHint =
        preferredLanguage === 'kashmiri'
          ? 'Kashmiri (کٲشُر / Koshur script or clear Kashmiri verse)'
          : preferredLanguage === 'urdu'
            ? 'Urdu (اُردو or Roman Urdu matching topic)'
            : preferredLanguage === 'hindi'
              ? 'Hindi / Hinglish'
              : preferredLanguage === 'english'
                ? 'English'
                : 'the natural language matching the user request (Hinglish, Hindi, Urdu, Kashmiri, or English)';

      const { ai, ttsAi } = getAiClients();
      const composePrompt = isPureInstrumental
        ? `Design a professional ${isLong2Min ? '2-minute (120-second)' : '35-second'} musical beat & instrumental score blueprint for "${cleanTopic}".
Return JSON with:
- "title": catchy studio track title
- "stanzas": array containing 1 short atmospheric subtitle describing the vibe
- "vocalStyle": crisp beat intro cue
- "arrangement": instruments, drum groove, bassline, and progression notes
- "beatStyle": one of "trap_rap", "pop_groove", "boom_bap_lofi", "sufi_acoustic", "cinematic_epic"
- "keyScale": one of "yaman", "bhairavi", "hijaz", "major_pop", "minor_trap", "cinematic"
- "tempoBpm": integer BPM between 74 and 132.`
        : isRap
          ? `Write a FIRE, hard-hitting, studio-grade ${isLong2Min ? '4-part (Hook, Verse 1, Verse 2, Outro Hook)' : '2-part (Hook & Verse)'} RAP / HIP-HOP track about "${cleanTopic}" in ${langHint}.
CRITICAL RAP PERFORMANCE RULES:
- Use tight internal rhymes, multisyllabic punchlines, crisp rhythmic cadence, and swagger!
- Format every stanza with short punchy bars separated by commas and line breaks so a vocal artist delivers it tightly on a beat (e.g. "Yeah, listen! / Raat bhar jaaga main, sapno ke peeche, / Mehnat ki aag hai, dar nahi neeche!"). Include natural hype ad-libs like "Yeah!", "Check!", "Let's go!" where appropriate.
- Audio mode: ${withMusic ? 'Over a hard-hitting 808 trap/hip-hop drum beat' : 'A cappella rhythmic rap flow'}.
Return JSON with:
- "title": fire rap track title
- "stanzas": array of ${isLong2Min ? '4' : '2'} rhythmic rap sections (under 360 chars each)
- "vocalStyle": specific rap delivery style (e.g., "Fast rhythmic hip-hop rap delivery with sharp consonant punch, energetic groove, and confident attitude")
- "arrangement": brief beat & flow description
- "beatStyle": "trap_rap"
- "keyScale": "minor_trap" or "hijaz"
- "tempoBpm": integer BPM between 92 and 126.`
          : `Compose a catchy, studio-quality, emotionally expressive ${cleanStyle} about "${cleanTopic}" in ${langHint}.
Audio length target: ${isLong2Min ? 'FULL 2-MINUTE TRACK (4 rich distinct sections: Chorus/Matla, Verse 1, Verse 2, Grand Finale — 4 rhythmic lines per section)' : '2 catchy tight sections (Chorus + Verse, 4 lines each, ~30–40 seconds)'}.
Audio mode: ${withMusic ? 'With full studio beat and musical accompaniment' : 'Pure a cappella vocal recitation without background music'}.
Make every line lyrical with rhythmic meter, crisp pauses, and natural <breath> cues so it flows smoothly with the beat.
Return JSON with:
- "title": memorable track title
- "stanzas": array of ${isLong2Min ? '4' : '2'} rhythmic stanzas (under 380 chars each)
- "vocalStyle": rich 1-sentence vocal performance direction tailored for ${cleanStyle}
- "arrangement": brief note describing the groove and instrumentation
- "beatStyle": one of "trap_rap", "pop_groove", "boom_bap_lofi", "sufi_acoustic", "cinematic_epic"
- "keyScale": one of "yaman", "bhairavi", "hijaz", "major_pop", "minor_trap", "cinematic"
- "tempoBpm": integer BPM between 70 and 124.`;

      const interaction = await generateWithModelFallback((model) =>
        ai.interactions.create({
          model,
          input: composePrompt,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                title: { type: 'string' },
                stanzas: { type: 'array', items: { type: 'string' } },
                vocalStyle: { type: 'string' },
                arrangement: { type: 'string' },
                beatStyle: { type: 'string' },
                keyScale: { type: 'string' },
                tempoBpm: { type: 'integer' },
              },
              required: ['title', 'stanzas', 'vocalStyle', 'arrangement', 'beatStyle', 'keyScale', 'tempoBpm'],
            },
          },
          store: false,
        })
      );

      const composed =
        extractJsonObject<{
          title?: string;
          stanzas?: string[];
          vocalStyle?: string;
          arrangement?: string;
          beatStyle?: string;
          keyScale?: string;
          tempoBpm?: number;
        }>(interaction.output_text || '') || {};

      const stanzas = (composed.stanzas || [])
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, isLong2Min ? 4 : 2);
      const fullLyrics =
        stanzas.length > 0 ? stanzas.join('\n\n') : cleanTopic;

      const selectedVoiceKey: AssistantVoiceId =
        voiceType && voiceType in VOICE_PROFILES
          ? (voiceType as AssistantVoiceId)
          : isRap
            ? 'hindi_male'
            : /naat|nasheed|hamd/i.test(cleanStyle)
              ? 'naat_male'
              : preferredLanguage === 'kashmiri'
                ? 'kashmiri_male'
                : 'urdu_male';
      const voiceProfile = VOICE_PROFILES[selectedVoiceKey];
      const ttsStyle = isRap
        ? `Energetic, fast-paced, rhythmic hip-hop rapper and studio vocalist performing tight punchy bars on beat with charisma and sharp articulation. ${composed.vocalStyle || ''}`
        : isPopSong
          ? `Melodious, expressive, upbeat contemporary singer performing rhythmic lyrical verses with warmth and musical cadence. ${composed.vocalStyle || ''}`
          : isLoFi
            ? `Smooth, relaxed, soulful late-night lo-fi vocalist and spoken-word artist with intimate studio warmth. ${composed.vocalStyle || ''}`
            : `${voiceProfile.style}. ${composed.vocalStyle || `Perform this ${cleanStyle} in a melodious, deeply soulful, expressive studio vocal voice.`}`;

      let audioBase64 = '';
      let audioMime = 'audio/wav';
      let ttsQuotaExhausted = false;
      let ttsNotice = '';

      if (!isPureInstrumental && stanzas.length > 0) {
        // Synthesize combined stanzas in ONE single TTS call to conserve Free Tier RPM/RPD quota
        const singlePassText = stanzas.join('\n<breath>\n').slice(0, 1150);
        const ttsResult = await synthesizeSpeechWithQuotaGuard(
          ttsAi,
          singlePassText,
          voiceProfile.voiceName,
          ttsStyle
        );
        audioBase64 = ttsResult.audioBase64;
        audioMime = ttsResult.mimeType;
        ttsQuotaExhausted = ttsResult.quotaExhausted;
        ttsNotice = ttsResult.notice || '';
      }

      const defaultBeatStyle = isRap
        ? 'trap_rap'
        : isLoFi
          ? 'boom_bap_lofi'
          : isPopSong
            ? 'pop_groove'
            : /naat|kalam|urdu/i.test(cleanStyle)
              ? 'sufi_acoustic'
              : 'pop_groove';

      return res.json({
        ok: true,
        title: composed.title || `${cleanStyle} Creation`,
        lyrics: fullLyrics.slice(0, 1600),
        arrangement:
          composed.arrangement ||
          (withMusic ? 'Studio vocals with punchy drum beat & music' : 'Pure studio vocal recitation'),
        audioBase64,
        mimeType: audioMime,
        ttsQuotaExhausted,
        ttsNotice,
        voiceType: selectedVoiceKey,
        withMusic: Boolean(withMusic || isPureInstrumental),
        style: cleanStyle,
        targetDurationSec: isLong2Min ? 120 : 36,
        beatStyle: composed.beatStyle || defaultBeatStyle,
        keyScale: composed.keyScale || (isRap ? 'minor_trap' : 'major_pop'),
        tempoBpm: Number(composed.tempoBpm) || (isRap ? 102 : isLoFi ? 80 : 96),
      });
    } catch (err) {
      const { status, message } = extractErrorDetails(err);
      return res.status(status).json({ error: message || 'Audio composition failed.' });
    }
  });

  app.post('/api/ai/code-website', async (req, res) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        return res.status(500).json({ error: 'GEMINI_API_KEY is not configured in Settings > Secrets.' });
      }
      const { prompt, history } = req.body as {
        prompt?: string;
        history?: Array<{ role: 'user' | 'assistant'; text: string }>;
      };
      const cleanPrompt = (prompt || 'Build a modern responsive landing page').trim().slice(0, 2000);
      const { ai } = getAiClients();
      const systemInstruction = `You are a world-class Senior Frontend Architect & UI/UX Product Designer.
Build a COMPLETE, PRODUCTION-GRADE, responsive standalone HTML5 website for the user's request.
Technical & Design Standards:
- Load Tailwind CSS CDN (<script src="https://cdn.tailwindcss.com"></script>) AND Google Fonts pairing (e.g., Plus Jakarta Sans + Space Grotesk or Playfair Display) in <head>.
- Use a cohesive, intentional color system with crisp contrast, subtle borders, refined spacing, and smooth CSS transitions/animations.
- Include rich, domain-authentic sections (clean 3-zone navbar with mobile drawer toggle, expressive hero with bespoke inline SVG illustration/mock dashboard—NEVER broken external image URLs, interactive feature/product explorer tabs or filters, metrics strip, pricing/catalog cards with interactive toggles or cart/quote state, testimonials/FAQ accordion, and working interactive contact/booking form with live confirmation toast/message).
- Write clean vanilla JavaScript inside <script> so EVERY tab, filter, accordion, mobile menu, and form genuinely works inside the live preview!
- Return JSON strictly with "title", "description", and "htmlCode".`;

      const historyText = buildHistoryTranscript(history);
      const userInput = historyText
        ? `Previous conversation context:\n${historyText}\n\nLatest request:\n${cleanPrompt}`
        : cleanPrompt;

      const interaction = await generateWithModelFallback((model) =>
        ai.interactions.create({
          model,
          input: userInput,
          system_instruction: systemInstruction,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                title: { type: 'string' },
                description: { type: 'string' },
                htmlCode: { type: 'string' },
              },
              required: ['title', 'description', 'htmlCode'],
            },
          },
          store: false,
        })
      );
      const rawOut = (interaction.output_text || '').trim();
      const parsed = extractJsonObject<{
        title?: string;
        description?: string;
        htmlCode?: string;
      }>(rawOut);
      let htmlCode = parsed?.htmlCode || '';
      if (!htmlCode && /<!doctype html|<html/i.test(rawOut)) {
        const htmlMatch = rawOut.match(/<!doctype html[\s\S]*<\/html>|<html[\s\S]*<\/html>/i);
        htmlCode = htmlMatch?.[0] || rawOut;
      }
      if (!htmlCode) {
        throw new Error('Could not generate website HTML. Please try again.');
      }
      return res.json({
        ok: true,
        title: parsed?.title || 'Custom AI Website',
        description: parsed?.description || 'Production-grade responsive HTML & Tailwind CSS site.',
        htmlCode,
      });
    } catch (err) {
      const { status, message } = extractErrorDetails(err);
      return res.status(status).json({ error: message || 'Website code generation failed.' });
    }
  });

  app.post('/api/assistant/chat', async (req, res) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        return res.status(500).json({
          error: 'GEMINI_API_KEY is not configured in Settings > Secrets.',
        });
      }

      const body = req.body as {
        message?: string;
        history?: Array<{ role: 'user' | 'assistant'; text: string }>;
        imageDataUrl?: string;
        audioDataUrl?: string;
        userName?: string;
        preferredLanguage?: 'auto' | 'kashmiri' | 'urdu' | 'hindi' | 'english';
        voiceType?: string;
      };

      const { ai } = getAiClients();
      const userText = (body.message || '').trim();
      const parsedAudio = body.audioDataUrl
        ? parseDataUrl(body.audioDataUrl, 'audio/webm')
        : null;
      const parsedImg = body.imageDataUrl
        ? parseDataUrl(body.imageDataUrl, 'image/jpeg')
        : null;

      if (!userText && !parsedAudio && !parsedImg) {
        return res.status(400).json({
          error: 'Please enter a question, record a voice note, or attach a photo.',
        });
      }

      const systemInstruction = buildSystemPrompt(
        body.preferredLanguage,
        body.userName,
        body.voiceType
      );

      const historyText = buildHistoryTranscript(body.history);
      if (parsedAudio) {
        const audioInput: Array<
          | { type: 'image'; mime_type: string; data: string }
          | { type: 'audio'; mime_type: string; data: string }
          | { type: 'text'; text: string }
        > = [];
        if (parsedImg) {
          audioInput.push({
            type: 'image',
            mime_type: parsedImg.mimeType,
            data: parsedImg.data,
          });
        }
        audioInput.push({
          type: 'audio',
          mime_type: parsedAudio.mimeType,
          data: parsedAudio.data,
        });

        const audioPrompt = `${historyText ? `Conversation context:\n${historyText}\n\n` : ''}Listen carefully to the user's voice audio (which may be in Urdu, Hindi, Hinglish, Roman Urdu, or English). First transcribe accurately what they said into "transcript", then answer their question clearly and helpfully in "reply" in their comfortable language.${userText && userText !== 'Voice question' ? ` Additional context: ${userText}` : ''}`;
        audioInput.push({ type: 'text', text: audioPrompt });

        const audioInteraction = await generateWithModelFallback((model) =>
          ai.interactions.create({
            model,
            input: audioInput,
            system_instruction: systemInstruction,
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: {
                type: 'object',
                properties: {
                  transcript: {
                    type: 'string',
                    description: 'Accurate verbatim transcript of the user audio.',
                  },
                  reply: {
                    type: 'string',
                    description: 'Warm, helpful assistant answer matching the user language.',
                  },
                },
                required: ['transcript', 'reply'],
              },
            },
            store: false,
          })
        );

        const rawJson = (audioInteraction.output_text || '').trim();
        const parsed = extractJsonObject<{ transcript?: string; reply?: string }>(rawJson);
        const transcript = (parsed?.transcript || '').trim();
        const reply = (parsed?.reply || rawJson || '').trim();

        return res.json({
          reply:
            reply ||
            'I heard your voice note — could you please repeat your question a bit more clearly?',
          transcript,
        });
      }

      const currentInput: Array<
        | { type: 'image'; mime_type: string; data: string }
        | { type: 'text'; text: string }
      > = [];
      if (parsedImg) {
        currentInput.push({
          type: 'image',
          mime_type: parsedImg.mimeType,
          data: parsedImg.data,
        });
      }
      const promptText = userText || 'Please examine this photo and answer helpfully.';
      currentInput.push({
        type: 'text',
        text: historyText ? `Conversation context:\n${historyText}\n\nUser: ${promptText}` : promptText,
      });

      const interaction = await generateWithModelFallback((model) =>
        ai.interactions.create({
          model,
          input: currentInput,
          system_instruction: systemInstruction,
          store: false,
        })
      );

      const reply =
        (interaction.output_text || '').trim() ||
        'I am ready to help! Could you share a little more detail about your question?';
      return res.json({ reply, transcript: '' });
    } catch (err) {
      const { status, message } = extractErrorDetails(err);
      console.error('Assistant chat error:', message);
      return res.status(status).json({ error: message });
    }
  });

  app.post('/api/assistant/tts', async (req, res) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        return res.status(500).json({
          error: 'GEMINI_API_KEY is not configured in Settings > Secrets.',
        });
      }

      const body = req.body as { text?: string; voiceType?: string };
      const cleanText = stripMarkdownForSpeech(body.text || '').slice(0, 900);
      if (!cleanText) {
        return res.status(400).json({ error: 'Text is required for speech.' });
      }

      const voiceKey: AssistantVoiceId =
        body.voiceType && body.voiceType in VOICE_PROFILES
          ? (body.voiceType as AssistantVoiceId)
          : 'hindi_female';
      const voiceProfile = VOICE_PROFILES[voiceKey];

      const { ttsAi } = getAiClients();
      const ttsResult = await synthesizeSpeechWithQuotaGuard(
        ttsAi,
        cleanText,
        voiceProfile.voiceName,
        voiceProfile.style
      );

      if (!ttsResult.audioBase64) {
        return res.json({
          audioBase64: '',
          fallbackToBrowser: true,
          quotaExhausted: ttsResult.quotaExhausted,
          notice: ttsResult.notice || 'Using device speech synthesis.',
        });
      }

      return res.json({
        audioBase64: ttsResult.audioBase64,
        mimeType: ttsResult.mimeType,
        voiceType: voiceKey,
      });
    } catch (err) {
      const { status, message } = extractErrorDetails(err);
      if (status === 429 || status === 503) {
        console.warn('TTS temporary high demand, client will use browser speech:', message);
        return res.json({
          audioBase64: '',
          fallbackToBrowser: true,
          notice: message,
        });
      }
      console.error('TTS error:', message);
      return res.status(status).json({ error: message });
    }
  });

  app.post('/api/ai/transcribe', async (req, res) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        return res.status(500).json({ error: 'GEMINI_API_KEY is not configured.' });
      }
      const body = req.body as {
        audioDataUrl?: string;
        audioBase64?: string;
        mimeType?: string;
      };
      let rawMime = String(body.mimeType || '').trim();
      let base64Data = String(body.audioBase64 || '').trim();
      if (!base64Data && body.audioDataUrl) {
        const match = String(body.audioDataUrl).match(/^data:([^;,]+);base64,(.+)$/);
        if (match) {
          rawMime = match[1];
          base64Data = match[2];
        }
      }
      if (!base64Data) {
        return res.status(400).json({ error: 'Valid audio data is required for transcription.' });
      }
      const mimeType = rawMime.includes('webm')
        ? 'audio/webm'
        : rawMime.includes('ogg')
          ? 'audio/ogg'
          : rawMime.includes('mp4')
            ? 'audio/mp4'
            : rawMime || 'audio/webm';
      const { ai } = getAiClients();
      const resp = await generateWithModelFallback((model) =>
        ai.interactions.create({
          model,
          input: [
            { type: 'audio', mime_type: mimeType, data: base64Data },
            {
              type: 'text',
              text: 'Transcribe this audio accurately in its original spoken language (Hindi, Hinglish, Urdu, Kashmiri, or English). Return only the clean transcript text without commentary.',
            },
          ],
          store: false,
        })
      );
      const transcript = (resp.output_text || '').trim() || 'Could not detect clear speech.';
      return res.json({ transcript });
    } catch (err) {
      const { status, message } = extractErrorDetails(err);
      return res.status(status).json({ error: message });
    }
  });

  app.post('/api/ai/translate', async (req, res) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        return res.status(500).json({ error: 'GEMINI_API_KEY is not configured.' });
      }
      const body = req.body as { text?: string; targetLanguage?: string };
      const text = String(body.text || '').trim().slice(0, 2000);
      const targetLanguage = String(body.targetLanguage || 'English').trim().slice(0, 40);
      if (!text) {
        return res.status(400).json({ error: 'Text is required for translation.' });
      }
      const { ai } = getAiClients();
      const resp = await generateWithModelFallback((model) =>
        ai.interactions.create({
          model,
          input: `Translate the following message naturally into ${targetLanguage}. Return ONLY the translated text.\n\n"${text}"`,
          store: false,
        })
      );
      const translation = (resp.output_text || '').trim();
      return res.json({ translation, translated: translation, targetLanguage });
    } catch (err) {
      const { status, message } = extractErrorDetails(err);
      return res.status(status).json({ error: message });
    }
  });

  app.post('/api/ai/summarize-call', async (req, res) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        return res.status(500).json({ error: 'GEMINI_API_KEY is not configured.' });
      }
      const body = req.body as { transcript?: string; peerName?: string; durationSec?: number };
      const transcript = String(body.transcript || '').trim().slice(0, 6000);
      if (!transcript) {
        return res.status(400).json({ error: 'Transcript text is required for call summary.' });
      }
      const { ai } = getAiClients();
      const resp = await generateWithModelFallback((model) =>
        ai.interactions.create({
          model,
          input: `Create a crisp, helpful summary of this call with ${body.peerName || 'caller'} (${body.durationSec || 0}s). Include:\n1. Summary (2 sentences)\n2. Key Points (bullets)\n3. Next Steps / Action Items.\n\nTranscript:\n${transcript}`,
          store: false,
        })
      );
      return res.json({ summary: (resp.output_text || '').trim() });
    } catch (err) {
      const { status, message } = extractErrorDetails(err);
      return res.status(status).json({ error: message });
    }
  });

  // Unified AI Toolkit for missing writing, grammar, replies, summarization, safety, OCR & builder tasks
  app.post('/api/ai/toolkit', async (req, res) => {
    try {
      const body = req.body as {
        mode?: string;
        text?: string;
        context?: string;
        tone?: string;
        targetLanguage?: string;
      };
      const mode = String(body.mode || 'write').trim().toLowerCase();
      const text = String(body.text || '').trim().slice(0, 8000);
      const context = String(body.context || '').trim().slice(0, 4000);
      const tone = String(body.tone || 'friendly').trim().slice(0, 40);
      const targetLanguage = String(body.targetLanguage || 'English').trim().slice(0, 40);

      if (!text && !context) {
        return res.status(400).json({ error: 'Please provide input text or context.' });
      }

      if (!process.env.GEMINI_API_KEY) {
        // Helpful deterministic local fallback when server lacks GEMINI_API_KEY
        const lower = (text || context).toLowerCase();
        const isSpam = /(otp|lottery|winner|click here|kyc|suspended|bank blocked|urgent prize|loan approved|upi pin)/i.test(lower);
        const fallbackMap: Record<string, string> = {
          write: `Hey! ${text || context} — please let me know what works best for you.`,
          replies: '1. Sounds good, thanks!\n2. I will check and get back to you shortly.\n3. Can you share a bit more detail?',
          grammar: text.replace(/\s+/g, ' ').trim(),
          summarize_chat: `Key takeaway: ${(text || context).slice(0, 220)}${(text || context).length > 220 ? '...' : ''}`,
          spam_scam: isSpam
            ? 'Risk Level: HIGH (Suspicious/Scam)\nReasons: Matches common scam/phishing keywords (OTP/KYC/prize/urgency).\nAdvice: Do NOT share OTP, PIN, or click unknown links.'
            : 'Risk Level: LOW (Looks Safe)\nNo obvious phishing/spam keywords detected. Still verify sender identity before sending money.',
          sentiment: 'Language: Auto-detected\nSentiment: Neutral\nTone: Conversational',
          document: `Document Summary: ${(text || context).slice(0, 260)}`,
          moderation: isSpam
            ? 'Status: FLAGGED — Potential spam/scam language detected.'
            : 'Status: APPROVED — No abusive or spam patterns detected.',
          auto_reply: `Thanks for reaching out! Regarding "${(text || context).slice(0, 60)}", I will reply as soon as possible.`,
          recommendations: '1. Create a channel for daily updates\n2. Pin important rules & announcements\n3. Try Voice Transcription & Smart Replies',
          knowledge: `Saved note reference: ${(text || context).slice(0, 200)}`,
          support: 'Thank you for contacting support! Please share your issue details and we will assist you right away.',
          storyboard: `Scene 1 (0-3s): Opening visual of ${text || context}\nScene 2 (3-7s): Close-up detail with smooth motion\nScene 3 (7-10s): Dramatic wide shot with title overlay`,
          voice_translate: text || context,
          reminders: `Reminder detected from message: "${(text || context).slice(0, 120)}"`,
        };
        return res.json({
          ok: true,
          mode,
          result: fallbackMap[mode] || text || context,
          fallback: true,
        });
      }

      const prompts: Record<string, string> = {
        write: `Write a clear, natural ${tone} chat message based on this instruction. Return ONLY the message text ready to send.\n\nInstruction: ${text}\nContext: ${context}`,
        replies: `Suggest exactly 3 short, natural, varied reply options to the following message (tone: ${tone}). Format strictly as:\n1. ...\n2. ...\n3. ...\n\nMessage:\n${text}`,
        grammar: `Correct all grammar, spelling, punctuation, and clarity issues in the text below. Keep the original language and tone. Return ONLY the corrected text.\n\nText:\n${text}`,
        summarize_chat: `Summarize this chat or group conversation concisely with:\n- Overview (1-2 lines)\n- Key Points (bullets)\n- Action Items / Decisions\n\nConversation:\n${text || context}`,
        spam_scam: `Analyze the following message, phone number, or caller text for spam, phishing, OTP theft, or scam risk. Respond cleanly with:\n- Risk Level: LOW / MEDIUM / HIGH\n- Category: Safe / Telemarketer / Spam / Scam\n- Why: brief bullet points\n- Recommended Action: 1 sentence\n\nInput:\n${text || context}`,
        sentiment: `Analyze the language and sentiment of this text. Respond cleanly with:\n- Detected Language:\n- Sentiment: Positive / Neutral / Negative / Urgent\n- Emotional Tone:\n- Suggested Response Tone:\n\nText:\n${text}`,
        document: `Summarize and explain the key facts, figures, deadlines, and takeaways from this document or file content:\n\n${text || context}`,
        moderation: `Moderate this chat/group message for harassment, hate speech, scams, NSFW, or spam. Return:\n- Status: APPROVED / REVIEW / FLAGGED\n- Reason (1 line)\n- Safer Rewrite (only if flagged)\n\nMessage:\n${text}`,
        auto_reply: `Draft a crisp, polite automatic reply (greeting/away/FAQ style) in ${tone} tone for this incoming customer/friend message:\n\n${text}`,
        recommendations: `Suggest 5 relevant channels, group topics, or content ideas tailored to this user interest:\n\n${text || context}`,
        knowledge: `You are a Personal Knowledge Assistant. Answer the question accurately using the provided notes/context. If the notes don't cover it, say so clearly and give a helpful tip.\n\nNotes:\n${context}\n\nQuestion:\n${text}`,
        support: `You are a helpful, concise customer support assistant for MingleWaveChat. Help resolve this user issue politely in 2-4 sentences:\n\n${text}`,
        storyboard: `Create a 4-scene short AI video storyboard (prompt-ready visual descriptions, camera angles, lighting, and captions) for this idea:\n\n${text}`,
        voice_translate: `Translate this spoken voice message naturally into ${targetLanguage} while preserving meaning and conversational tone. Return ONLY the translated text.\n\n${text}`,
        reminders: `Extract any actionable reminders, dates, times, or tasks from this message as clean bullet points (or say "No clear reminder found" with a suggestion).\n\nMessage:\n${text}`,
      };

      const prompt = prompts[mode] || prompts.write;
      const { ai } = getAiClients();
      const resp = await generateWithModelFallback((model) =>
        ai.interactions.create({
          model,
          input: prompt,
          store: false,
        })
      );
      const result = (resp.output_text || '').trim();
      const suggestions =
        mode === 'replies'
          ? result
              .split('\n')
              .map((line) => line.replace(/^\s*\d+[.)]\s*/, '').trim())
              .filter(Boolean)
              .slice(0, 4)
          : undefined;
      return res.json({ ok: true, mode, result, suggestions });
    } catch (err) {
      const { status, message } = extractErrorDetails(err);
      return res.status(status).json({ error: message });
    }
  });

  app.post('/api/ai/ocr', async (req, res) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        return res.status(500).json({ error: 'GEMINI_API_KEY is not configured for OCR.' });
      }
      const body = req.body as { imageBase64?: string; mimeType?: string; prompt?: string };
      const raw = String(body.imageBase64 || '').trim();
      if (!raw) {
        return res.status(400).json({ error: 'Image is required for OCR.' });
      }
      const cleanBase64 = raw.includes(',') ? raw.split(',')[1] : raw;
      const mimeType = String(body.mimeType || 'image/png').trim();
      const { ai } = getAiClients();
      const resp = await generateWithModelFallback((model) =>
        ai.interactions.create({
          model,
          input: [
            {
              type: 'text',
              text:
                body.prompt?.trim() ||
                'Extract ALL readable text from this image accurately (OCR). Then briefly describe what the image shows in 1-2 lines.',
            },
            {
              type: 'image',
              mime_type: mimeType,
              data: cleanBase64,
            },
          ],
          store: false,
        })
      );
      return res.json({ ok: true, text: (resp.output_text || '').trim() });
    } catch (err) {
      const { status, message } = extractErrorDetails(err);
      return res.status(status).json({ error: message });
    }
  });

  // Dynamic SEO endpoints for Google Search indexing
  const resolvePublicBaseUrl = (req: express.Request): string => {
    const envUrl = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
    if (envUrl && /^https?:\/\//i.test(envUrl)) return envUrl;
    const forwardedProto = String(req.headers['x-forwarded-proto'] || '')
      .split(',')[0]
      .trim();
    const proto = forwardedProto || req.protocol || 'https';
    const host = req.get('host') || `localhost:${PORT}`;
    return `${proto}://${host}`;
  };

  app.get('/robots.txt', (req, res) => {
    const baseUrl = resolvePublicBaseUrl(req);
    res
      .type('text/plain')
      .send(`User-agent: *\nAllow: /\nSitemap: ${baseUrl}/sitemap.xml\n`);
  });

  app.get('/sitemap.xml', (req, res) => {
    const baseUrl = resolvePublicBaseUrl(req).replace(/&/g, '&amp;');
    const lastMod = new Date().toISOString().slice(0, 10);
    res.type('application/xml').send(
      `<?xml version="1.0" encoding="UTF-8"?>\n` +
        `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
        `  <url>\n` +
        `    <loc>${baseUrl}/</loc>\n` +
        `    <lastmod>${lastMod}</lastmod>\n` +
        `    <changefreq>weekly</changefreq>\n` +
        `    <priority>1.0</priority>\n` +
        `  </url>\n` +
        `</urlset>\n`
    );
  });

  setupMinecraftMultiplayer(app, httpServer);
  setupRacingMultiplayer(app, httpServer);

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`MingleWaveChat server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();

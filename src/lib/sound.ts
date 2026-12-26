// Pure Web Audio API sound effects + Gemini TTS speech playback with Kashmiri/Urdu/Hindi/English support
import {
  apiFetch,
  isStaticMissingBackendResponse,
  markStaticBackendMissing,
  shouldBypassMissingBackend,
} from './api';

let audioCtx: AudioContext | null = null;
let currentSpeechAudio: HTMLAudioElement | null = null;
let currentSpeechObjectUrl: string | null = null;
let currentFetchController: AbortController | null = null;
let speechToken = 0;
let serverTtsBlockedUntil = 0;

export type PreferredLanguage = 'auto' | 'kashmiri' | 'urdu' | 'hindi' | 'english';

export type AssistantVoiceId =
  | 'hindi_male'
  | 'hindi_female'
  | 'urdu_male'
  | 'urdu_female'
  | 'kashmiri_male'
  | 'kashmiri_female'
  | 'english_male'
  | 'english_female'
  | 'naat_male'
  | 'naat_female'
  | 'storyteller_male'
  | 'studio_female';

export interface AssistantVoiceOption {
  id: AssistantVoiceId;
  label: string;
  shortLabel: string;
  language: Exclude<PreferredLanguage, 'auto'>;
  gender: 'male' | 'female';
  sampleText: string;
}

export const ASSISTANT_VOICES: AssistantVoiceOption[] = [
  {
    id: 'hindi_male',
    label: 'Hindi Male (Warm)',
    shortLabel: 'Hindi (M)',
    language: 'hindi',
    gender: 'male',
    sampleText: 'नमस्ते! मैं MingleWaveChat Assistant हूँ। आप मुझसे कोई भी सवाल पूछ सकते हैं।',
  },
  {
    id: 'hindi_female',
    label: 'Hindi Female (Sweet)',
    shortLabel: 'Hindi (F)',
    language: 'hindi',
    gender: 'female',
    sampleText: 'नमस्ते! मैं MingleWaveChat Assistant हूँ। बताइए आज मैं आपकी क्या मदद कर सकती हूँ?',
  },
  {
    id: 'urdu_male',
    label: 'Urdu Male (Poetic)',
    shortLabel: 'Urdu (M)',
    language: 'urdu',
    gender: 'male',
    sampleText: 'السلام علیکم! میں MingleWaveChat Assistant ہوں۔ آپ مجھ سے کوئی بھی سوال پوچھ سکتے ہیں۔',
  },
  {
    id: 'urdu_female',
    label: 'Urdu Female (Graceful)',
    shortLabel: 'Urdu (F)',
    language: 'urdu',
    gender: 'female',
    sampleText: 'السلام علیکم! میں MingleWaveChat Assistant ہوں۔ بتائیے آج میں آپ کی کیا مدد کر سکتی ہوں؟',
  },
  {
    id: 'kashmiri_male',
    label: 'Kashmiri Male (کٲشُر)',
    shortLabel: 'Kashmiri (M)',
    language: 'kashmiri',
    gender: 'male',
    sampleText: 'اسلام علیکم! بہٕ چھُس تُہُنٛد MingleWaveChat Assistant۔ تۄہہِ کیاہ چھُو پُژھُن؟',
  },
  {
    id: 'kashmiri_female',
    label: 'Kashmiri Female (کٲشُر)',
    shortLabel: 'Kashmiri (F)',
    language: 'kashmiri',
    gender: 'female',
    sampleText: 'اسلام علیکم! بہٕ چھَس تُہٕنٛز MingleWaveChat Assistant۔ ؤنِو کِتھ کٔنؠ کَرٕ مَدَتھ؟',
  },
  {
    id: 'naat_male',
    label: 'Naat & Nasheed Male (Melodious)',
    shortLabel: 'Naat (M)',
    language: 'urdu',
    gender: 'male',
    sampleText: 'یا نبی سلام علیک، یا رسول سلام علیک، صلوٰۃ اللہ علیک۔',
  },
  {
    id: 'naat_female',
    label: 'Naat & Nasheed Female (Serene)',
    shortLabel: 'Naat (F)',
    language: 'urdu',
    gender: 'female',
    sampleText: 'مصطفیٰ جانِ رحمت پہ لاکھوں سلام، شمعِ بزمِ ہدایت پہ لاکھوں سلام۔',
  },
  {
    id: 'storyteller_male',
    label: 'Deep Storyteller (Baritone)',
    shortLabel: 'Story (M)',
    language: 'english',
    gender: 'male',
    sampleText: 'Welcome to MingleWaveChat Studio. Let me bring your stories, poems, and ideas to life.',
  },
  {
    id: 'studio_female',
    label: 'Studio Host (Expressive)',
    shortLabel: 'Studio (F)',
    language: 'english',
    gender: 'female',
    sampleText: 'Hey there! Ready to create images, music, websites, or chat in Kashmiri, Urdu, Hindi, and English!',
  },
  {
    id: 'english_male',
    label: 'English Male (Clear)',
    shortLabel: 'English (M)',
    language: 'english',
    gender: 'male',
    sampleText: 'Hello! I am MingleWaveChat Assistant. Ask me anything anytime.',
  },
  {
    id: 'english_female',
    label: 'English Female (Bright)',
    shortLabel: 'English (F)',
    language: 'english',
    gender: 'female',
    sampleText: 'Hello! I am MingleWaveChat Assistant. How can I help you today?',
  },
];

export function isAssistantVoiceId(val: unknown): val is AssistantVoiceId {
  return ASSISTANT_VOICES.some((v) => v.id === val);
}

export function getAssistantVoiceOption(
  voiceType: AssistantVoiceId = 'hindi_female'
): AssistantVoiceOption {
  return (
    ASSISTANT_VOICES.find((v) => v.id === voiceType) || ASSISTANT_VOICES[1]
  );
}

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function unlockAudioPlayback(): void {
  try {
    const ctx = getCtx();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  } catch {
    // Ignore
  }
}

function detectSpeechLang(
  text: string,
  preferred: PreferredLanguage = 'auto',
  voiceType: AssistantVoiceId = 'hindi_female'
): string {
  if (/[\u0600-\u06FF]/.test(text)) return 'ur-PK';
  if (/[\u0900-\u097F]/.test(text)) return 'hi-IN';
  if (preferred === 'urdu' || preferred === 'kashmiri') return 'ur-PK';
  if (preferred === 'hindi') return 'hi-IN';
  if (preferred === 'english') return 'en-US';
  const voiceOpt = getAssistantVoiceOption(voiceType);
  if (voiceOpt.language === 'urdu' || voiceOpt.language === 'kashmiri') return 'ur-PK';
  if (voiceOpt.language === 'hindi') return 'hi-IN';
  return 'en-IN';
}

function base64ToBlobUrl(base64: string, mimeType: string): string {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: mimeType });
  return URL.createObjectURL(blob);
}

function pickBrowserVoice(
  voices: SpeechSynthesisVoice[],
  targetLang: string,
  gender: 'male' | 'female'
): { voice: SpeechSynthesisVoice | undefined; matchedGender: boolean } {
  const prefix = targetLang.split('-')[0].toLowerCase();
  const maleRe = /\b(male|man|rishi|prabhat|madhur|hemant|daniel|alex|david|mark|arthur|aaron|guy|james|adam|oliver|george|thomas|asad|salman)\b/i;
  const femaleRe = /\b(female|woman|lekha|swara|kalpana|heera|neerja|uzma|samantha|karen|victoria|zira|aria|jenny|ava|sara|tessa|moira|veena|priya)\b/i;
  const genderRe = gender === 'male' ? maleRe : femaleRe;

  const langMatches = voices.filter((v) =>
    v.lang.toLowerCase().startsWith(prefix)
  );
  const altMatches =
    prefix === 'ur' && langMatches.length === 0
      ? voices.filter((v) => v.lang.toLowerCase().startsWith('hi'))
      : [];
  const pool =
    langMatches.length > 0
      ? langMatches
      : altMatches.length > 0
        ? altMatches
        : voices.filter((v) => v.lang.toLowerCase().startsWith('en'));

  const gendered = pool.find((v) => genderRe.test(v.name));
  if (gendered) {
    return { voice: gendered, matchedGender: true };
  }
  return { voice: pool[0] || voices[0], matchedGender: false };
}

async function loadBrowserVoices(): Promise<SpeechSynthesisVoice[]> {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return [];
  }
  const immediate = window.speechSynthesis.getVoices();
  if (immediate.length > 0) return immediate;
  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      window.speechSynthesis.removeEventListener('voiceschanged', finish);
      resolve(window.speechSynthesis.getVoices());
    };
    window.speechSynthesis.addEventListener('voiceschanged', finish);
    window.setTimeout(finish, 180);
  });
}

export function stopActiveSpeech(): void {
  speechToken += 1;
  if (currentFetchController) {
    currentFetchController.abort();
    currentFetchController = null;
  }
  if (currentSpeechAudio) {
    currentSpeechAudio.onended = null;
    currentSpeechAudio.onerror = null;
    currentSpeechAudio.pause();
    currentSpeechAudio.src = '';
    currentSpeechAudio = null;
  }
  if (currentSpeechObjectUrl) {
    URL.revokeObjectURL(currentSpeechObjectUrl);
    currentSpeechObjectUrl = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

export async function speakAssistantText(
  text: string,
  onEnd?: () => void,
  preferredLang: PreferredLanguage = 'auto',
  voiceType: AssistantVoiceId = 'hindi_female'
): Promise<{ ok: boolean; source: 'gemini' | 'browser' | 'cancelled' | 'error'; error?: string }> {
  stopActiveSpeech();
  const myToken = speechToken;
  const rawClean = text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/[*_`#>~]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const clean =
    rawClean.length > 890
      ? rawClean.slice(0, 890).replace(/[^.!?।\n]*$/, '').trim() || rawClean.slice(0, 890)
      : rawClean;
  if (!clean) {
    onEnd?.();
    return { ok: false, source: 'error', error: 'Empty text' };
  }

  let ended = false;
  const finish = () => {
    if (ended) return;
    ended = true;
    onEnd?.();
  };

  let ttsError = '';
  if (!shouldBypassMissingBackend() && Date.now() >= serverTtsBlockedUntil) {
    const controller = new AbortController();
    currentFetchController = controller;

    try {
      const res = await apiFetch('/api/assistant/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: clean, voiceType }),
        signal: controller.signal,
      });
      if (myToken !== speechToken) {
        finish();
        return { ok: false, source: 'cancelled' };
      }
      if (res.ok) {
        const data = (await res.json()) as {
          audioBase64?: string;
          mimeType?: string;
          fallbackToBrowser?: boolean;
          quotaExhausted?: boolean;
          notice?: string;
        };
        if (myToken !== speechToken) {
          finish();
          return { ok: false, source: 'cancelled' };
        }
        if (data.quotaExhausted) {
          serverTtsBlockedUntil = Date.now() + 60 * 1000;
        }
        if (data.audioBase64) {
          const objUrl = base64ToBlobUrl(
            data.audioBase64,
            data.mimeType || 'audio/wav'
          );
          currentSpeechObjectUrl = objUrl;
          const audio = new Audio(objUrl);
          currentSpeechAudio = audio;
          audio.onended = () => {
            if (currentSpeechAudio === audio) {
              currentSpeechAudio = null;
            }
            if (currentSpeechObjectUrl === objUrl) {
              URL.revokeObjectURL(objUrl);
              currentSpeechObjectUrl = null;
            }
            finish();
          };
          audio.onerror = () => {
            if (currentSpeechAudio === audio) {
              currentSpeechAudio = null;
            }
            if (currentSpeechObjectUrl === objUrl) {
              URL.revokeObjectURL(objUrl);
              currentSpeechObjectUrl = null;
            }
            finish();
          };
          await audio.play();
          return { ok: true, source: 'gemini' };
        }
        if (data.notice) {
          ttsError = data.notice;
        }
      } else {
        if (isStaticMissingBackendResponse(res)) {
          markStaticBackendMissing();
          serverTtsBlockedUntil = Date.now() + 30 * 60 * 1000;
        }
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        ttsError = errData.error || `TTS service error (${res.status})`;
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        finish();
        return { ok: false, source: 'cancelled' };
      }
      ttsError = err instanceof Error ? err.message : 'TTS request failed';
    } finally {
      if (currentFetchController === controller) {
        currentFetchController = null;
      }
    }
  }

  if (myToken !== speechToken) {
    finish();
    return { ok: false, source: 'cancelled' };
  }

  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      const voices = await loadBrowserVoices();
      if (myToken !== speechToken) {
        finish();
        return { ok: false, source: 'cancelled' };
      }
      const voiceOpt = getAssistantVoiceOption(voiceType);
      const targetLang = detectSpeechLang(clean, preferredLang, voiceType);
      const { voice, matchedGender } = pickBrowserVoice(
        voices,
        targetLang,
        voiceOpt.gender
      );
      const utter = new SpeechSynthesisUtterance(clean);
      utter.lang = targetLang;
      utter.rate = 0.96;
      if (voice) {
        utter.voice = voice;
      }
      if (!matchedGender) {
        utter.pitch = voiceOpt.gender === 'male' ? 0.9 : 1.08;
      }
      utter.onend = () => finish();
      utter.onerror = () => finish();
      window.speechSynthesis.speak(utter);
      return { ok: true, source: 'browser', error: ttsError || undefined };
    } catch {
      finish();
      return { ok: false, source: 'error', error: ttsError || 'Speech playback unavailable' };
    }
  }

  finish();
  return { ok: false, source: 'error', error: ttsError || 'Speech playback unavailable' };
}

export function playSendPop(enabled = true): void {
  if (!enabled) return;
  try {
    const ctx = getCtx();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.06);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.08);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.09);
  } catch {
    // Ignore
  }
}

export function playReceivePop(enabled = true): void {
  if (!enabled) return;
  try {
    const ctx = getCtx();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(990, ctx.currentTime + 0.08);
    gain.gain.setValueAtTime(0.09, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.11);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.12);
  } catch {
    // Ignore
  }
}

export function playCallEndTone(enabled = true): void {
  if (!enabled) return;
  try {
    const ctx = getCtx();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(480, ctx.currentTime);
    osc.frequency.setValueAtTime(340, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.1, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.28);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.3);
  } catch {
    // Ignore
  }
}

export function startRingtone(type: 'outgoing' | 'incoming', enabled = true): () => void {
  if (!enabled) return () => {};
  let stopped = false;

  const playBurst = () => {
    if (stopped) return;
    try {
      const ctx = getCtx();
      if (!ctx) return;
      if (type === 'outgoing') {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(425, ctx.currentTime);
        gain.gain.setValueAtTime(0.05, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.85);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.9);
      } else {
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          navigator.vibrate([380, 180, 380]);
        }
        const notes = [587.33, 783.99, 880, 783.99];
        notes.forEach((freq, idx) => {
          const t = ctx.currentTime + idx * 0.14;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq, t);
          gain.gain.setValueAtTime(0.11, t);
          gain.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(t);
          osc.stop(t + 0.14);
        });
      }
    } catch {
      // Ignore
    }
  };

  playBurst();
  const interval = window.setInterval(playBurst, type === 'outgoing' ? 2400 : 1800);

  return () => {
    stopped = true;
    window.clearInterval(interval);
    if (type === 'incoming' && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(0);
    }
  };
}

let activeIncomingRingtoneStopper: (() => void) | null = null;

export function playIncomingRingtone(): void {
  if (activeIncomingRingtoneStopper) return;
  activeIncomingRingtoneStopper = startRingtone('incoming', true);
}

export function stopIncomingRingtone(): void {
  if (activeIncomingRingtoneStopper) {
    activeIncomingRingtoneStopper();
    activeIncomingRingtoneStopper = null;
  }
}

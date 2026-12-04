// Pure Web Audio API sound effects + Gemini TTS speech playback with Urdu/Hindi/English fallback for MingleWaveChat
import { getApiUrl } from './api';

let audioCtx: AudioContext | null = null;
let currentSpeechAudio: HTMLAudioElement | null = null;

export type PreferredLanguage = 'auto' | 'urdu' | 'hindi' | 'english';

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

function detectSpeechLang(text: string, preferred: PreferredLanguage = 'auto'): string {
  if (/[\u0600-\u06FF]/.test(text)) return 'ur-PK';
  if (/[\u0900-\u097F]/.test(text)) return 'hi-IN';
  if (preferred === 'urdu') return 'ur-PK';
  if (preferred === 'hindi') return 'hi-IN';
  if (preferred === 'english') return 'en-US';
  return 'en-IN';
}

export function stopActiveSpeech(): void {
  if (currentSpeechAudio) {
    currentSpeechAudio.pause();
    currentSpeechAudio.src = '';
    currentSpeechAudio = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

export async function speakAssistantText(
  text: string,
  onEnd?: () => void,
  preferredLang: PreferredLanguage = 'auto'
): Promise<void> {
  stopActiveSpeech();
  const clean = text.trim();
  if (!clean) {
    onEnd?.();
    return;
  }

  try {
    const res = await fetch(getApiUrl('/api/assistant/tts'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: clean }),
    });
    if (res.ok) {
      const data = (await res.json()) as { audioBase64?: string; mimeType?: string };
      if (data.audioBase64) {
        const audio = new Audio(
          `data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`
        );
        currentSpeechAudio = audio;
        audio.onended = () => {
          if (currentSpeechAudio === audio) currentSpeechAudio = null;
          onEnd?.();
        };
        audio.onerror = () => {
          if (currentSpeechAudio === audio) currentSpeechAudio = null;
          onEnd?.();
        };
        await audio.play();
        return;
      }
    }
  } catch {
    // Fall back to browser speech synthesis if server TTS unavailable
  }

  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    const utter = new SpeechSynthesisUtterance(clean);
    const targetLang = detectSpeechLang(clean, preferredLang);
    utter.lang = targetLang;
    const voices = window.speechSynthesis.getVoices();
    const matchedVoice =
      voices.find((v) => v.lang.toLowerCase().startsWith(targetLang.split('-')[0])) ||
      voices.find((v) => v.lang.toLowerCase().startsWith('en'));
    if (matchedVoice) {
      utter.voice = matchedVoice;
    }
    utter.onend = () => onEnd?.();
    utter.onerror = () => onEnd?.();
    window.speechSynthesis.speak(utter);
  } else {
    onEnd?.();
  }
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
        const notes = [587.33, 783.99, 880, 783.99];
        notes.forEach((freq, idx) => {
          const t = ctx.currentTime + idx * 0.14;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq, t);
          gain.gain.setValueAtTime(0.08, t);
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
  };
}

// Client-side Multi-Instrument Stereo Audio Mastering Engine + IndexedDB cache + High-DPI PNG exporter

const DB_NAME = 'mingle_audio_studio';
const STORE_NAME = 'tracks';
const MEMORY_CACHE = new Map<string, Blob>();

export interface StudioAudioMeta {
  title: string;
  style: string;
  withMusic: boolean;
  voiceType: string;
  lyrics: string;
  durationSec: number;
  targetDurationSec?: number;
  keyScale?: string;
  tempoBpm?: number;
  isInstrumental?: boolean;
}

export function encodeStudioAudioMeta(meta: StudioAudioMeta): string {
  return `mingle-studio-audio:${JSON.stringify(meta)}`;
}

export function decodeStudioAudioMeta(mediaUrl: string): StudioAudioMeta | null {
  if (!mediaUrl.startsWith('mingle-studio-audio:')) return null;
  try {
    return JSON.parse(mediaUrl.slice('mingle-studio-audio:'.length)) as StudioAudioMeta;
  } catch {
    return null;
  }
}

function openStudioDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveStudioAudio(key: string, blob: Blob): Promise<void> {
  MEMORY_CACHE.set(key, blob);
  const db = await openStudioDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(blob, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function getStudioAudio(key: string): Promise<Blob | null> {
  const cached = MEMORY_CACHE.get(key);
  if (cached) return cached;
  const db = await openStudioDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => {
        const val = req.result;
        if (val instanceof Blob) {
          MEMORY_CACHE.set(key, val);
          resolve(val);
        } else {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function audioBufferToWavBlob(buffer: AudioBuffer): Blob {
  const numChannels = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const length = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = length * blockAlign;
  const wavBuffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(wavBuffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  const channels: Float32Array[] = [];
  for (let ch = 0; ch < numChannels; ch++) {
    channels.push(buffer.getChannelData(ch));
  }

  let offset = 44;
  for (let i = 0; i < length; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = Math.max(-1, Math.min(1, channels[ch][i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([wavBuffer], { type: 'audio/wav' });
}

interface ScalePreset {
  chords: number[][];
  melody: number[];
}

function getScalePreset(keyScale?: string, isSpiritual?: boolean): ScalePreset {
  const k = (keyScale || '').toLowerCase();
  if (k === 'hijaz') {
    return {
      chords: [
        [146.83, 185.0, 220.0], // D major (Hijaz tonic)
        [155.56, 196.0, 233.08], // Eb major
        [130.81, 155.56, 196.0], // Cm
        [146.83, 185.0, 220.0], // D major
      ],
      melody: [293.66, 311.13, 369.99, 392.0, 440.0, 466.16, 554.37, 587.33],
    };
  }
  if (k === 'bhairavi') {
    return {
      chords: [
        [130.81, 155.56, 196.0], // Cm
        [138.59, 174.61, 207.65], // Db
        [116.54, 146.83, 174.61], // Bb
        [130.81, 155.56, 196.0], // Cm
      ],
      melody: [261.63, 277.18, 311.13, 349.23, 392.0, 415.3, 466.16, 523.25],
    };
  }
  if (k === 'cinematic') {
    return {
      chords: [
        [164.81, 196.0, 246.94], // Em
        [130.81, 164.81, 196.0], // C
        [196.0, 246.94, 293.66], // G
        [146.83, 185.0, 220.0], // D
      ],
      melody: [329.63, 392.0, 440.0, 493.88, 523.25, 587.33, 659.25],
    };
  }
  if (k === 'major_pop' || (!k && !isSpiritual)) {
    return {
      chords: [
        [196.0, 246.94, 293.66], // G
        [146.83, 185.0, 220.0], // D
        [164.81, 196.0, 246.94], // Em
        [130.81, 164.81, 196.0], // C
      ],
      melody: [392.0, 440.0, 493.88, 587.33, 659.25, 739.99, 783.99],
    };
  }
  // Default: Yaman (serene spiritual harmonic scale)
  return {
    chords: [
      [146.83, 185.0, 220.0], // D - F# - A
      [164.81, 207.65, 246.94], // E - G# - B
      [196.0, 246.94, 293.66], // G - B - D
      [146.83, 185.0, 220.0], // D - F# - A
    ],
    melody: [293.66, 329.63, 369.99, 415.3, 440.0, 493.88, 554.37, 587.33],
  };
}

function createHallImpulseResponse(
  ctx: OfflineAudioContext,
  durationSec = 1.65,
  decay = 2.6
): AudioBuffer {
  const rate = ctx.sampleRate;
  const length = Math.floor(rate * durationSec);
  const impulse = ctx.createBuffer(2, length, rate);
  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      const n = i / length;
      const env = Math.pow(1 - n, decay);
      // Smooth filtered-like acoustic diffuse tail
      data[i] = (Math.random() * 2 - 1) * env * 0.45;
    }
  }
  return impulse;
}

function createNoiseBuffer(ctx: OfflineAudioContext, durationSec = 0.08): AudioBuffer {
  const length = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

export async function buildStudioAudioBlob(params: {
  vocalBase64?: string;
  mimeType?: string;
  withMusic: boolean;
  style?: string;
  targetDurationSec?: number;
  keyScale?: string;
  tempoBpm?: number;
}): Promise<{ blob: Blob; durationSec: number }> {
  const cleanVocalBase64 = (params.vocalBase64 || '').trim();
  const hasVocalInput = cleanVocalBase64.length > 0;
  const bytes = hasVocalInput ? base64ToUint8Array(cleanVocalBase64) : null;
  const rawBlob = bytes
    ? new Blob([bytes.buffer as ArrayBuffer], {
        type: params.mimeType || 'audio/wav',
      })
    : new Blob([], { type: 'audio/wav' });

  if (
    typeof window === 'undefined' ||
    !('OfflineAudioContext' in window || 'webkitOfflineAudioContext' in window)
  ) {
    return { blob: rawBlob, durationSec: params.targetDurationSec || 12 };
  }

  try {
    let vocalBuffer: AudioBuffer | null = null;
    if (bytes && bytes.length > 0) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const decodeCtx = new AudioCtx();
      vocalBuffer = await decodeCtx.decodeAudioData(bytes.buffer.slice(0) as ArrayBuffer);
      decodeCtx.close().catch(() => {});
    }

    const sampleRate = vocalBuffer?.sampleRate || 24000;
    const isPureInstrumental = !vocalBuffer || /^ai\s*music$/i.test(params.style || '');
    const withMusicEffective = Boolean(params.withMusic || isPureInstrumental);
    const requestedTarget = Number(params.targetDurationSec || 0);

    const OfflineCtx =
      window.OfflineAudioContext ||
      (window as unknown as { webkitOfflineAudioContext: typeof OfflineAudioContext })
        .webkitOfflineAudioContext;

    // 1. Pure Vocal-Only Studio Mastering (clean, warm, zero background music)
    if (!withMusicEffective && vocalBuffer) {
      const totalDuration = vocalBuffer.duration + 0.6;
      const totalFrames = Math.ceil(totalDuration * sampleRate);
      const offline = new OfflineCtx(2, totalFrames, sampleRate);

      const hallConvolver = offline.createConvolver();
      hallConvolver.buffer = createHallImpulseResponse(offline, 1.1, 3.2);
      const hallWet = offline.createGain();
      hallWet.gain.setValueAtTime(0.09, 0);
      hallConvolver.connect(hallWet);
      hallWet.connect(offline.destination);

      const vocalSource = offline.createBufferSource();
      vocalSource.buffer = vocalBuffer;

      const hp = offline.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(85, 0);

      const presence = offline.createBiquadFilter();
      presence.type = 'peaking';
      presence.frequency.setValueAtTime(2800, 0);
      presence.Q.setValueAtTime(1.1, 0);
      presence.gain.setValueAtTime(2.5, 0);

      const comp = offline.createDynamicsCompressor();
      comp.threshold.setValueAtTime(-18, 0);
      comp.ratio.setValueAtTime(3.2, 0);
      comp.attack.setValueAtTime(0.008, 0);
      comp.release.setValueAtTime(0.18, 0);

      const vocalGain = offline.createGain();
      vocalGain.gain.setValueAtTime(0.96, 0);

      vocalSource.connect(hp);
      hp.connect(presence);
      presence.connect(comp);
      comp.connect(vocalGain);
      vocalGain.connect(offline.destination);
      vocalGain.connect(hallConvolver);
      vocalSource.start(0.15);

      const rendered = await offline.startRendering();
      const wavBlob = audioBufferToWavBlob(rendered);
      return {
        blob: wavBlob,
        durationSec: Math.max(1, Math.round(rendered.duration)),
      };
    }

    // 2. Full Multi-Instrument Stereo Mastering (With Music / AI Music / 2-Min Tracks)
    const minDurationFromVocal = vocalBuffer ? vocalBuffer.duration + 6.0 : 35;
    const totalDuration = Math.min(
      135,
      Math.max(minDurationFromVocal, requestedTarget > 0 ? requestedTarget : 32)
    );
    const totalFrames = Math.ceil(totalDuration * sampleRate);
    const offline = new OfflineCtx(2, totalFrames, sampleRate);

    const isReverentVocal = /naat|urdu\s*poetry|hamd/i.test(params.style || '');
    const isSpiritual = /naat|nasheed|hamd|kalam|sufi/i.test(params.style || '');
    const bpm = Math.max(64, Math.min(120, Number(params.tempoBpm) || (isSpiritual ? 76 : 94)));
    const beatSec = 60 / bpm;
    const preset = getScalePreset(params.keyScale, isSpiritual);

    // Master limiter / compressor + warm hall reverb
    const masterComp = offline.createDynamicsCompressor();
    masterComp.threshold.setValueAtTime(-12, 0);
    masterComp.ratio.setValueAtTime(3.0, 0);
    masterComp.attack.setValueAtTime(0.01, 0);
    masterComp.release.setValueAtTime(0.22, 0);
    masterComp.connect(offline.destination);

    const hallConvolver = offline.createConvolver();
    hallConvolver.buffer = createHallImpulseResponse(offline, 1.75, 2.5);
    const hallReturn = offline.createGain();
    hallReturn.gain.setValueAtTime(0.24, 0);
    hallConvolver.connect(hallReturn);
    hallReturn.connect(masterComp);

    // Vocal track routing (starts at 3.2s after musical intro)
    const vocalEntrySec = vocalBuffer ? 3.2 : totalDuration;
    const vocalEndSec = vocalBuffer ? Math.min(totalDuration - 2.0, vocalEntrySec + vocalBuffer.duration) : 0;

    if (vocalBuffer) {
      const vocalSource = offline.createBufferSource();
      vocalSource.buffer = vocalBuffer;

      const hp = offline.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(90, 0);

      const presence = offline.createBiquadFilter();
      presence.type = 'peaking';
      presence.frequency.setValueAtTime(2900, 0);
      presence.Q.setValueAtTime(1.1, 0);
      presence.gain.setValueAtTime(2.8, 0);

      const vocalComp = offline.createDynamicsCompressor();
      vocalComp.threshold.setValueAtTime(-17, 0);
      vocalComp.ratio.setValueAtTime(3.4, 0);

      const vocalGain = offline.createGain();
      vocalGain.gain.setValueAtTime(0.96, 0);

      const vocalVerbSend = offline.createGain();
      vocalVerbSend.gain.setValueAtTime(0.16, 0);

      vocalSource.connect(hp);
      hp.connect(presence);
      presence.connect(vocalComp);
      vocalComp.connect(vocalGain);
      vocalGain.connect(masterComp);
      vocalGain.connect(vocalVerbSend);
      vocalVerbSend.connect(hallConvolver);
      vocalSource.start(vocalEntrySec);
    }

    // Music bus with dynamic ducking so intro, interludes & outro shine cleanly
    const musicBus = offline.createGain();
    const introLevel = isPureInstrumental ? 0.56 : 0.44;
    const underVocalLevel = 0.22;

    musicBus.gain.setValueAtTime(0.001, 0);
    musicBus.gain.linearRampToValueAtTime(introLevel, 1.4);
    if (vocalBuffer) {
      musicBus.gain.setValueAtTime(introLevel, Math.max(1.5, vocalEntrySec - 0.5));
      musicBus.gain.linearRampToValueAtTime(underVocalLevel, vocalEntrySec + 0.5);
      musicBus.gain.setValueAtTime(underVocalLevel, Math.max(vocalEntrySec + 0.6, vocalEndSec - 0.3));
      musicBus.gain.linearRampToValueAtTime(introLevel * 0.92, Math.min(totalDuration - 0.8, vocalEndSec + 0.7));
    }
    musicBus.gain.setValueAtTime(
      vocalBuffer ? introLevel * 0.92 : introLevel,
      Math.max(1.8, totalDuration - 2.6)
    );
    musicBus.gain.exponentialRampToValueAtTime(0.001, totalDuration);

    const warmthFilter = offline.createBiquadFilter();
    warmthFilter.type = 'lowpass';
    warmthFilter.frequency.setValueAtTime(isSpiritual ? 1350 : 2100, 0);

    musicBus.connect(warmthFilter);
    warmthFilter.connect(masterComp);
    warmthFilter.connect(hallConvolver);

    // Layer A: Lush Detuned Warm String / Harmonium Pads + Sub Bass
    const chordBarsSec = beatSec * 4;
    for (let t = 0; t < totalDuration; t += chordBarsSec) {
      const chordIdx = Math.floor(t / chordBarsSec) % preset.chords.length;
      const chord = preset.chords[chordIdx];
      const segEnd = Math.min(totalDuration, t + chordBarsSec + 0.15);

      // Deep warm sub-bass one octave lower
      const bassOsc = offline.createOscillator();
      const bassGain = offline.createGain();
      bassOsc.type = 'sine';
      bassOsc.frequency.setValueAtTime(chord[0] / 2, t);
      bassGain.gain.setValueAtTime(0.001, t);
      bassGain.gain.linearRampToValueAtTime(0.32, t + 0.25);
      bassGain.gain.setValueAtTime(0.26, Math.max(t + 0.3, segEnd - 0.4));
      bassGain.gain.linearRampToValueAtTime(0.001, segEnd);
      bassOsc.connect(bassGain);
      bassGain.connect(musicBus);
      bassOsc.start(t);
      bassOsc.stop(segEnd + 0.02);

      // Detuned stereo pad voices
      chord.forEach((freq, idx) => {
        [-5, 5].forEach((detuneCents, dIdx) => {
          const osc = offline.createOscillator();
          const g = offline.createGain();
          const panner = offline.createStereoPanner();
          panner.pan.setValueAtTime(dIdx === 0 ? -0.35 : 0.35, t);
          osc.type = idx === 0 ? 'triangle' : 'sine';
          osc.frequency.setValueAtTime(freq, t);
          osc.detune.setValueAtTime(detuneCents, t);
          g.gain.setValueAtTime(0.001, t);
          g.gain.linearRampToValueAtTime(idx === 0 ? 0.12 : 0.075, t + 0.75);
          g.gain.setValueAtTime(idx === 0 ? 0.11 : 0.068, Math.max(t + 0.8, segEnd - 0.7));
          g.gain.linearRampToValueAtTime(0.001, segEnd);
          osc.connect(g);
          g.connect(panner);
          panner.connect(musicBus);
          osc.start(t);
          osc.stop(segEnd + 0.04);
        });
      });
    }

    // Layer B: Stereo Plucked Santoor / Acoustic / Oud Arpeggios
    const arpStep = beatSec / 2;
    const arpPattern = [0, 2, 4, 2, 5, 3, 4, 1, 6, 4, 5, 2, 7, 5, 3, 2];
    for (let step = 0, t = 0.2; t < totalDuration - 0.8; step++, t += arpStep) {
      const noteIdx = arpPattern[step % arpPattern.length] % preset.melody.length;
      const freq = preset.melody[noteIdx];
      const osc = offline.createOscillator();
      const harmonic = offline.createOscillator();
      const g = offline.createGain();
      const panner = offline.createStereoPanner();
      panner.pan.setValueAtTime(step % 2 === 0 ? -0.45 : 0.45, t);

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      harmonic.type = 'sine';
      harmonic.frequency.setValueAtTime(freq * 2, t);

      const hGain = offline.createGain();
      hGain.gain.setValueAtTime(0.28, t);
      harmonic.connect(hGain);
      hGain.connect(g);

      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(isPureInstrumental ? 0.14 : 0.095, t + 0.025);
      g.gain.exponentialRampToValueAtTime(0.001, Math.min(totalDuration, t + arpStep * 1.6));

      osc.connect(g);
      g.connect(panner);
      panner.connect(musicBus);
      osc.start(t);
      harmonic.start(t);
      const stopAt = Math.min(totalDuration, t + arpStep * 1.7);
      osc.stop(stopAt);
      harmonic.stop(stopAt);
    }

    // Layer C: Expressive Lead Melody during Instrumental Mode or Intro / Outro
    const leadPattern = [0, 2, 3, 4, 3, 2, 1, 0, 2, 4, 5, 4, 3, 2, 4, 2];
    const leadStep = beatSec;
    for (let step = 0, t = 0.4; t < totalDuration - 1.2; step++, t += leadStep) {
      const duringVocals = vocalBuffer && t >= vocalEntrySec && t <= vocalEndSec;
      if (duringVocals && !isPureInstrumental) {
        continue; // Keep vocal clear when singing/reciting
      }
      // Phrase breathing every 8th beat
      if (step % 8 === 7) continue;

      const phraseOffset = Math.floor(step / 16) % 2;
      const noteIdx = (leadPattern[step % leadPattern.length] + phraseOffset) % preset.melody.length;
      const freq = preset.melody[noteIdx];
      const osc = offline.createOscillator();
      const leadFilter = offline.createBiquadFilter();
      const g = offline.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, t);
      leadFilter.type = 'lowpass';
      leadFilter.frequency.setValueAtTime(freq * 2.4, t);

      const dur = leadStep * 0.92;
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(isPureInstrumental ? 0.13 : 0.1, t + 0.09);
      g.gain.exponentialRampToValueAtTime(0.001, Math.min(totalDuration, t + dur));

      osc.connect(leadFilter);
      leadFilter.connect(g);
      g.connect(musicBus);
      osc.start(t);
      osc.stop(Math.min(totalDuration, t + dur + 0.03));
    }

    // Layer D: Soft Acoustic Frame-Drum / Kick & Shaker (for Song / AI Music / Nasheed)
    if (!isReverentVocal) {
      const noiseBuf = createNoiseBuffer(offline, 0.06);
      for (let beat = 0, t = 0.0; t < totalDuration - 0.6; beat++, t += beatSec / 2) {
        const subBeat = beat % 8;
        // Soft warm kick / frame drum thump on beats 0 and 4 (and syncopated 3/6 for pop)
        if (subBeat === 0 || subBeat === 4 || (!isSpiritual && subBeat === 3)) {
          const kick = offline.createOscillator();
          const kGain = offline.createGain();
          kick.type = 'sine';
          kick.frequency.setValueAtTime(isSpiritual ? 92 : 108, t);
          kick.frequency.exponentialRampToValueAtTime(42, t + 0.12);
          kGain.gain.setValueAtTime(0.001, t);
          kGain.gain.linearRampToValueAtTime(isSpiritual ? 0.22 : 0.28, t + 0.01);
          kGain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
          kick.connect(kGain);
          kGain.connect(musicBus);
          kick.start(t);
          kick.stop(t + 0.24);
        }

        // Soft filtered shaker on off-beats
        if (subBeat % 2 === 1) {
          const shaker = offline.createBufferSource();
          shaker.buffer = noiseBuf;
          const hp = offline.createBiquadFilter();
          hp.type = 'bandpass';
          hp.frequency.setValueAtTime(5200, t);
          hp.Q.setValueAtTime(1.4, t);
          const sGain = offline.createGain();
          sGain.gain.setValueAtTime(0.001, t);
          sGain.gain.linearRampToValueAtTime(isSpiritual ? 0.035 : 0.05, t + 0.006);
          sGain.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
          shaker.connect(hp);
          hp.connect(sGain);
          sGain.connect(musicBus);
          shaker.start(t);
        }
      }
    }

    const rendered = await offline.startRendering();
    const wavBlob = audioBufferToWavBlob(rendered);
    return {
      blob: wavBlob,
      durationSec: Math.max(1, Math.round(rendered.duration)),
    };
  } catch {
    return { blob: rawBlob, durationSec: params.targetDurationSec || 12 };
  }
}

export async function exportImageDataUrlAsPng(
  dataUrl: string,
  filename = 'mingle-ai-art.png'
): Promise<void> {
  if (!dataUrl) return;
  try {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Image load failed'));
      img.src = dataUrl;
    });
    const baseW = img.naturalWidth || 1024;
    const baseH = img.naturalHeight || 1024;
    const scale = Math.max(1, 2048 / Math.max(baseW, baseH));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(baseW * scale);
    canvas.height = Math.round(baseH * scale);
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const pngUrl = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = pngUrl;
      a.download = filename;
      a.click();
      return;
    }
  } catch {
    // Fallback direct download
  }
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename.replace(/\.png$/, '.svg');
  a.click();
}

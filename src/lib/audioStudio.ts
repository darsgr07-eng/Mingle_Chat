// Client-side Multi-Instrument & Studio Drum-Machine Beat Mastering Engine + IndexedDB cache + High-DPI PNG exporter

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
  beatStyle?: string;
  keyScale?: string;
  tempoBpm?: number;
  isInstrumental?: boolean;
  ttsQuotaFallback?: boolean;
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

function trimAudioBufferSilence(
  ctx: OfflineAudioContext,
  buffer: AudioBuffer,
  threshold = 0.012
): AudioBuffer {
  const data = buffer.getChannelData(0);
  const rate = buffer.sampleRate;
  let start = 0;
  while (start < data.length - 1 && Math.abs(data[start]) < threshold) {
    start++;
  }
  start = Math.max(0, start - Math.floor(rate * 0.03));

  let end = data.length - 1;
  while (end > start + rate * 0.25 && Math.abs(data[end]) < threshold) {
    end--;
  }
  end = Math.min(data.length, end + Math.floor(rate * 0.08));

  const trimmedLen = Math.max(1, end - start);
  const out = ctx.createBuffer(buffer.numberOfChannels, trimmedLen, rate);
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    out.getChannelData(ch).set(buffer.getChannelData(ch).subarray(start, end));
  }
  return out;
}

interface ScalePreset {
  chords: number[][];
  melody: number[];
}

function getScalePreset(keyScale?: string, isSpiritual?: boolean): ScalePreset {
  const k = (keyScale || '').toLowerCase();
  if (k === 'minor_trap') {
    return {
      chords: [
        [130.81, 155.56, 196.0], // Cm
        [103.83, 130.81, 155.56], // Ab
        [116.54, 146.83, 174.61], // Bb
        [123.47, 146.83, 196.0], // G/B
      ],
      melody: [261.63, 311.13, 349.23, 392.0, 415.3, 466.16, 523.25, 622.25],
    };
  }
  if (k === 'hijaz') {
    return {
      chords: [
        [146.83, 185.0, 220.0], // D major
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
  // Yaman (spiritual serene scale)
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
  durationSec = 1.6,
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
      data[i] = (Math.random() * 2 - 1) * env * 0.42;
    }
  }
  return impulse;
}

function createNoiseBuffer(ctx: OfflineAudioContext, durationSec = 0.25): AudioBuffer {
  const length = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

function createWarmSaturationCurve(drive = 2.2): Float32Array<ArrayBuffer> {
  const samples = 1024;
  const buf = new ArrayBuffer(samples * 4);
  const curve = new Float32Array(buf);
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / samples - 1;
    curve[i] = ((3 + drive) * x * 20 * (Math.PI / 180)) / (Math.PI + drive * Math.abs(x));
  }
  return curve;
}

function triggerKick(
  ctx: OfflineAudioContext,
  dest: AudioNode,
  t: number,
  isTrap808: boolean,
  gainAmount = 0.72
): void {
  const osc = ctx.createOscillator();
  const clickOsc = ctx.createOscillator();
  const clickGain = ctx.createGain();
  const g = ctx.createGain();

  osc.type = 'sine';
  osc.frequency.setValueAtTime(isTrap808 ? 155 : 135, t);
  osc.frequency.exponentialRampToValueAtTime(isTrap808 ? 44 : 48, t + (isTrap808 ? 0.14 : 0.09));

  clickOsc.type = 'triangle';
  clickOsc.frequency.setValueAtTime(920, t);
  clickOsc.frequency.exponentialRampToValueAtTime(120, t + 0.018);
  clickGain.gain.setValueAtTime(0.32 * gainAmount, t);
  clickGain.gain.exponentialRampToValueAtTime(0.001, t + 0.022);

  const decaySec = isTrap808 ? 0.42 : 0.24;
  g.gain.setValueAtTime(0.001, t);
  g.gain.linearRampToValueAtTime(gainAmount, t + 0.005);
  g.gain.exponentialRampToValueAtTime(0.001, t + decaySec);

  osc.connect(g);
  clickOsc.connect(clickGain);
  clickGain.connect(dest);
  g.connect(dest);

  osc.start(t);
  clickOsc.start(t);
  osc.stop(t + decaySec + 0.02);
  clickOsc.stop(t + 0.03);
}

function triggerSnareClap(
  ctx: OfflineAudioContext,
  dest: AudioNode,
  noiseBuf: AudioBuffer,
  t: number,
  isTrapClap: boolean,
  gainAmount = 0.55
): void {
  // Punchy snare body
  const body = ctx.createOscillator();
  const bodyG = ctx.createGain();
  body.type = 'triangle';
  body.frequency.setValueAtTime(isTrapClap ? 210 : 185, t);
  body.frequency.exponentialRampToValueAtTime(95, t + 0.09);
  bodyG.gain.setValueAtTime(gainAmount * 0.52, t);
  bodyG.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
  body.connect(bodyG);
  bodyG.connect(dest);
  body.start(t);
  body.stop(t + 0.12);

  // Multi-transient crisp clap / snare wire snap
  const offsets = isTrapClap ? [-0.01, 0, 0.014] : [0];
  offsets.forEach((off, idx) => {
    const startAt = Math.max(0, t + off);
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const hp = ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.setValueAtTime(isTrapClap ? 2200 : 1850, startAt);
    hp.Q.setValueAtTime(0.85, startAt);
    const nG = ctx.createGain();
    nG.gain.setValueAtTime(0.001, startAt);
    nG.gain.linearRampToValueAtTime(gainAmount * (idx === offsets.length - 1 ? 0.58 : 0.34), startAt + 0.003);
    nG.gain.exponentialRampToValueAtTime(0.001, startAt + (isTrapClap ? 0.16 : 0.13));
    src.connect(hp);
    hp.connect(nG);
    nG.connect(dest);
    src.start(startAt);
    src.stop(startAt + 0.18);
  });
}

function triggerHiHat(
  ctx: OfflineAudioContext,
  dest: AudioNode,
  noiseBuf: AudioBuffer,
  t: number,
  openHat: boolean,
  panPos: number,
  gainAmount = 0.22
): void {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.setValueAtTime(7600, t);
  const g = ctx.createGain();
  const dur = openHat ? 0.19 : 0.045;
  g.gain.setValueAtTime(0.001, t);
  g.gain.linearRampToValueAtTime(gainAmount, t + 0.002);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);

  const panner = ctx.createStereoPanner();
  panner.pan.setValueAtTime(panPos, t);

  src.connect(hp);
  hp.connect(g);
  g.connect(panner);
  panner.connect(dest);
  src.start(t);
  src.stop(t + dur + 0.01);
}

export async function buildStudioAudioBlob(params: {
  vocalBase64?: string;
  mimeType?: string;
  withMusic: boolean;
  style?: string;
  targetDurationSec?: number;
  beatStyle?: string;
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
    const styleLower = (params.style || '').toLowerCase();
    const isRap = /rap|hip[\s-]*hop|trap/.test(styleLower) || params.beatStyle === 'trap_rap';
    const isLoFi = /lo[\s-]*fi|chill/.test(styleLower) || params.beatStyle === 'boom_bap_lofi';
    const isPureInstrumental = !vocalBuffer || /^ai\s*music$/i.test(params.style || '');
    const withMusicEffective = Boolean(params.withMusic || isPureInstrumental);
    const requestedTarget = Number(params.targetDurationSec || 0);

    const OfflineCtx =
      window.OfflineAudioContext ||
      (window as unknown as { webkitOfflineAudioContext: typeof OfflineAudioContext })
        .webkitOfflineAudioContext;

    // 1. Pure Vocal-Only Studio Mastering (clean, crisp, zero background music)
    if (!withMusicEffective && vocalBuffer) {
      const totalDuration = vocalBuffer.duration + 0.6;
      const totalFrames = Math.ceil(totalDuration * sampleRate);
      const offline = new OfflineCtx(2, totalFrames, sampleRate);

      const hallConvolver = offline.createConvolver();
      hallConvolver.buffer = createHallImpulseResponse(offline, 1.0, 3.2);
      const hallWet = offline.createGain();
      hallWet.gain.setValueAtTime(0.08, 0);
      hallConvolver.connect(hallWet);
      hallWet.connect(offline.destination);

      const vocalSource = offline.createBufferSource();
      vocalSource.buffer = vocalBuffer;

      const hp = offline.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(88, 0);

      const presence = offline.createBiquadFilter();
      presence.type = 'peaking';
      presence.frequency.setValueAtTime(3200, 0);
      presence.Q.setValueAtTime(1.1, 0);
      presence.gain.setValueAtTime(2.8, 0);

      const comp = offline.createDynamicsCompressor();
      comp.threshold.setValueAtTime(-18, 0);
      comp.ratio.setValueAtTime(3.4, 0);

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

    // 2. Full Beat + Multi-Instrument Studio Mastering
    const isReverentVocal = /naat|urdu\s*poetry|hamd/.test(styleLower);
    const isSpiritual = /naat|nasheed|hamd|kalam|sufi/.test(styleLower);
    const bpm = Math.max(
      68,
      Math.min(
        134,
        Number(params.tempoBpm) || (isRap ? 104 : isLoFi ? 80 : isSpiritual ? 76 : 98)
      )
    );
    const beatSec = 60 / bpm;
    const introBeats = isPureInstrumental ? 0 : 4; // Tight 1-bar count-in drum drop before vocals!
    const vocalEntrySec = introBeats * beatSec;

    // Trim silence from vocalBuffer so vocals lock straight into Beat 1
    let trimmedVocal: AudioBuffer | null = null;
    if (vocalBuffer) {
      const tempCtx = new OfflineCtx(vocalBuffer.numberOfChannels, 1, sampleRate);
      trimmedVocal = trimAudioBufferSilence(tempCtx, vocalBuffer);
    }

    const minDurationFromVocal = trimmedVocal ? vocalEntrySec + trimmedVocal.duration + 4.5 : 36;
    const totalDuration = Math.min(
      135,
      Math.max(minDurationFromVocal, requestedTarget > 0 ? requestedTarget : 36)
    );
    const totalFrames = Math.ceil(totalDuration * sampleRate);
    const offline = new OfflineCtx(2, totalFrames, sampleRate);

    const preset = getScalePreset(params.keyScale || (isRap ? 'minor_trap' : undefined), isSpiritual);

    // Master Chain: Stereo Limiter / Glue Compressor + Subtle Saturation
    const masterComp = offline.createDynamicsCompressor();
    masterComp.threshold.setValueAtTime(-10, 0);
    masterComp.ratio.setValueAtTime(3.6, 0);
    masterComp.attack.setValueAtTime(0.005, 0);
    masterComp.release.setValueAtTime(0.18, 0);
    masterComp.connect(offline.destination);

    const hallConvolver = offline.createConvolver();
    hallConvolver.buffer = createHallImpulseResponse(offline, isRap ? 1.15 : 1.7, 2.6);
    const hallReturn = offline.createGain();
    hallReturn.gain.setValueAtTime(isRap ? 0.16 : 0.24, 0);
    hallConvolver.connect(hallReturn);
    hallReturn.connect(masterComp);

    const vocalEndSec = trimmedVocal
      ? Math.min(totalDuration - 1.5, vocalEntrySec + trimmedVocal.duration)
      : 0;

    // Vocal Booth Processing Chain (Punchy EQ + Compression + Beat-Synced Stereo Delay)
    if (trimmedVocal) {
      const vocalSource = offline.createBufferSource();
      vocalSource.buffer = trimmedVocal;

      const hp = offline.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(95, 0);

      const deMud = offline.createBiquadFilter();
      deMud.type = 'peaking';
      deMud.frequency.setValueAtTime(260, 0);
      deMud.Q.setValueAtTime(1.2, 0);
      deMud.gain.setValueAtTime(-1.8, 0);

      const presence = offline.createBiquadFilter();
      presence.type = 'peaking';
      presence.frequency.setValueAtTime(3400, 0);
      presence.Q.setValueAtTime(1.0, 0);
      presence.gain.setValueAtTime(3.5, 0);

      const air = offline.createBiquadFilter();
      air.type = 'highshelf';
      air.frequency.setValueAtTime(8000, 0);
      air.gain.setValueAtTime(2.0, 0);

      const vocalComp = offline.createDynamicsCompressor();
      vocalComp.threshold.setValueAtTime(-19, 0);
      vocalComp.ratio.setValueAtTime(4.0, 0);
      vocalComp.attack.setValueAtTime(0.004, 0);
      vocalComp.release.setValueAtTime(0.14, 0);

      const vocalGain = offline.createGain();
      vocalGain.gain.setValueAtTime(0.95, 0);

      // Beat-synced 1/8th-note studio echo tail for Rap & Song glue
      const echoDelay = offline.createDelay(2.0);
      echoDelay.delayTime.setValueAtTime(Math.min(1.5, beatSec * 0.5), 0);
      const echoFilter = offline.createBiquadFilter();
      echoFilter.type = 'lowpass';
      echoFilter.frequency.setValueAtTime(2200, 0);
      const echoWet = offline.createGain();
      echoWet.gain.setValueAtTime(isRap ? 0.14 : 0.12, 0);
      const echoFeedback = offline.createGain();
      echoFeedback.gain.setValueAtTime(0.18, 0);

      const vocalVerbSend = offline.createGain();
      vocalVerbSend.gain.setValueAtTime(isRap ? 0.12 : 0.18, 0);

      vocalSource.connect(hp);
      hp.connect(deMud);
      deMud.connect(presence);
      presence.connect(air);
      air.connect(vocalComp);
      vocalComp.connect(vocalGain);

      vocalGain.connect(masterComp);
      vocalGain.connect(vocalVerbSend);
      vocalVerbSend.connect(hallConvolver);

      vocalGain.connect(echoDelay);
      echoDelay.connect(echoFilter);
      echoFilter.connect(echoWet);
      echoFilter.connect(echoFeedback);
      echoFeedback.connect(echoDelay);
      echoWet.connect(masterComp);

      vocalSource.start(vocalEntrySec);
    }

    // Separate Pad Bus (warm low-passed chords) vs Punchy Beat Bus (unfiltered crisp drums & 808s!)
    const padBus = offline.createGain();
    const beatBus = offline.createGain();
    const beatShaper = offline.createWaveShaper();
    beatShaper.curve = createWarmSaturationCurve(isRap ? 3.2 : 1.6);

    const introPadLevel = isPureInstrumental ? 0.42 : 0.34;
    const underPadLevel = isRap ? 0.16 : 0.2;
    const introBeatLevel = isPureInstrumental ? 0.85 : 0.78;
    const underBeatLevel = isRap ? 0.56 : 0.46;

    const applyDuckEnvelope = (bus: GainNode, hi: number, lo: number) => {
      bus.gain.setValueAtTime(0.001, 0);
      bus.gain.linearRampToValueAtTime(hi, Math.min(0.6, totalDuration * 0.2));
      if (trimmedVocal) {
        bus.gain.setValueAtTime(hi, Math.max(0.65, vocalEntrySec - 0.15));
        bus.gain.linearRampToValueAtTime(lo, vocalEntrySec + 0.15);
        bus.gain.setValueAtTime(lo, Math.max(vocalEntrySec + 0.2, vocalEndSec - 0.2));
        bus.gain.linearRampToValueAtTime(
          hi * 0.9,
          Math.min(totalDuration - 0.6, vocalEndSec + 0.35)
        );
      }
      bus.gain.setValueAtTime(
        trimmedVocal ? hi * 0.9 : hi,
        Math.max(1.2, totalDuration - 2.2)
      );
      bus.gain.exponentialRampToValueAtTime(0.001, totalDuration);
    };

    applyDuckEnvelope(padBus, introPadLevel, underPadLevel);
    applyDuckEnvelope(beatBus, introBeatLevel, underBeatLevel);

    const padLowpass = offline.createBiquadFilter();
    padLowpass.type = 'lowpass';
    padLowpass.frequency.setValueAtTime(isRap ? 1450 : isLoFi ? 1200 : 2100, 0);
    padBus.connect(padLowpass);
    padLowpass.connect(masterComp);
    padLowpass.connect(hallConvolver);

    beatBus.connect(beatShaper);
    beatShaper.connect(masterComp);

    // 1. Chords / Pads + 808 Sub-Bass Progression
    const chordBarsSec = beatSec * 4;
    for (let t = 0; t < totalDuration; t += chordBarsSec) {
      const chordIdx = Math.floor(t / chordBarsSec) % preset.chords.length;
      const chord = preset.chords[chordIdx];
      const segEnd = Math.min(totalDuration, t + chordBarsSec + 0.1);

      // Rhythmic 808 Sub-Bass (synced per beat in Trap/Pop, sustained in Spiritual)
      if (isRap || params.beatStyle === 'pop_groove') {
        const subHits = isRap ? [0, 1.5, 2.5] : [0, 1.5, 2, 3.5];
        subHits.forEach((bOff) => {
          const hitT = t + bOff * beatSec;
          if (hitT >= totalDuration - 0.3) return;
          const bassOsc = offline.createOscillator();
          const bassG = offline.createGain();
          bassOsc.type = 'sine';
          const rootHz = chord[0] / 2;
          bassOsc.frequency.setValueAtTime(rootHz * 1.35, hitT);
          bassOsc.frequency.exponentialRampToValueAtTime(rootHz, hitT + 0.055);
          const hitEnd = Math.min(totalDuration, hitT + beatSec * 1.1);
          bassG.gain.setValueAtTime(0.001, hitT);
          bassG.gain.linearRampToValueAtTime(isRap ? 0.44 : 0.34, hitT + 0.012);
          bassG.gain.exponentialRampToValueAtTime(0.001, hitEnd);
          bassOsc.connect(bassG);
          bassG.connect(beatBus);
          bassOsc.start(hitT);
          bassOsc.stop(hitEnd + 0.02);
        });
      } else {
        const bassOsc = offline.createOscillator();
        const bassG = offline.createGain();
        bassOsc.type = 'sine';
        bassOsc.frequency.setValueAtTime(chord[0] / 2, t);
        bassG.gain.setValueAtTime(0.001, t);
        bassG.gain.linearRampToValueAtTime(0.28, t + 0.2);
        bassG.gain.setValueAtTime(0.24, Math.max(t + 0.25, segEnd - 0.3));
        bassG.gain.linearRampToValueAtTime(0.001, segEnd);
        bassOsc.connect(bassG);
        bassG.connect(padBus);
        bassOsc.start(t);
        bassOsc.stop(segEnd + 0.02);
      }

      // Warm Stereo Chords (Rhodes / Dark Synth Pad / Harmonium)
      chord.forEach((freq, idx) => {
        [-6, 6].forEach((detuneCents, dIdx) => {
          const osc = offline.createOscillator();
          const g = offline.createGain();
          const panner = offline.createStereoPanner();
          panner.pan.setValueAtTime(dIdx === 0 ? -0.4 : 0.4, t);
          osc.type = isRap ? 'sawtooth' : idx === 0 ? 'triangle' : 'sine';
          osc.frequency.setValueAtTime(freq, t);
          osc.detune.setValueAtTime(detuneCents, t);
          g.gain.setValueAtTime(0.001, t);
          g.gain.linearRampToValueAtTime(isRap ? 0.055 : 0.1, t + (isRap ? 0.08 : 0.55));
          g.gain.setValueAtTime(isRap ? 0.045 : 0.09, Math.max(t + 0.6, segEnd - 0.5));
          g.gain.linearRampToValueAtTime(0.001, segEnd);
          osc.connect(g);
          g.connect(panner);
          panner.connect(padBus);
          osc.start(t);
          osc.stop(segEnd + 0.04);
        });
      });
    }

    // 2. Catchy Hook Riff / Plucked Trap Bell / Pop Synth / Santoor Arpeggio
    const arpStep = beatSec / 2;
    const arpPattern = isRap
      ? [0, 3, 2, 4, 0, 5, 4, 2]
      : [0, 2, 4, 2, 5, 3, 4, 1, 6, 4, 5, 2, 7, 5, 3, 2];
    for (let step = 0, t = 0; t < totalDuration - 0.6; step++, t += arpStep) {
      const noteIdx = arpPattern[step % arpPattern.length] % preset.melody.length;
      const freq = preset.melody[noteIdx];
      const osc = offline.createOscillator();
      const bellOver = offline.createOscillator();
      const g = offline.createGain();
      const panner = offline.createStereoPanner();
      panner.pan.setValueAtTime(step % 2 === 0 ? -0.38 : 0.38, t);

      osc.type = isRap ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, t);
      bellOver.type = 'sine';
      bellOver.frequency.setValueAtTime(freq * 2, t);
      const bG = offline.createGain();
      bG.gain.setValueAtTime(isRap ? 0.25 : 0.2, t);
      bellOver.connect(bG);
      bG.connect(g);

      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(isPureInstrumental ? 0.14 : isRap ? 0.085 : 0.09, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, Math.min(totalDuration, t + arpStep * 1.4));

      osc.connect(g);
      g.connect(panner);
      panner.connect(beatBus);
      panner.connect(hallConvolver);
      osc.start(t);
      bellOver.start(t);
      const stopAt = Math.min(totalDuration, t + arpStep * 1.5);
      osc.stop(stopAt);
      bellOver.stop(stopAt);
    }

    // 3. Lead Hook Melody (Intro / Outro & Instrumental Mode)
    const leadPattern = [0, 2, 3, 4, 3, 2, 1, 0, 2, 4, 5, 4, 3, 2, 4, 2];
    for (let step = 0, t = beatSec * 0.5; t < totalDuration - 1.0; step++, t += beatSec) {
      const duringVocals = trimmedVocal && t >= vocalEntrySec && t <= vocalEndSec;
      if (duringVocals && !isPureInstrumental) continue;
      if (step % 8 === 7) continue;

      const noteIdx = (leadPattern[step % leadPattern.length] + (Math.floor(step / 16) % 2)) % preset.melody.length;
      const freq = preset.melody[noteIdx];
      const osc = offline.createOscillator();
      const leadFilter = offline.createBiquadFilter();
      const g = offline.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, t);
      leadFilter.type = 'lowpass';
      leadFilter.frequency.setValueAtTime(freq * 2.8, t);
      const dur = beatSec * 0.85;
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(isPureInstrumental ? 0.12 : 0.09, t + 0.06);
      g.gain.exponentialRampToValueAtTime(0.001, Math.min(totalDuration, t + dur));

      osc.connect(leadFilter);
      leadFilter.connect(g);
      g.connect(padBus);
      osc.start(t);
      osc.stop(Math.min(totalDuration, t + dur + 0.03));
    }

    // 4. Crisp Studio Drum Machine (Kick, Snare/Clap, 16th Trap Hi-Hats & Rolls)
    if (!isReverentVocal) {
      const noiseBuf = createNoiseBuffer(offline, 0.25);
      const sixteenth = beatSec / 4;
      const totalSixteenths = Math.floor((totalDuration - 0.4) / sixteenth);

      for (let s = 0; s < totalSixteenths; s++) {
        const t = s * sixteenth;
        const stepInBar = s % 16; // 16-step bar
        const barIdx = Math.floor(s / 16);

        if (isRap) {
          // Trap / Hip-Hop Beat: Hard syncopated Kick, Clap on 2 & 4 (steps 4 & 12), 16th Hat rolls
          if (stepInBar === 0 || stepInBar === 6 || stepInBar === 10 || (barIdx % 2 === 1 && stepInBar === 14)) {
            triggerKick(offline, beatBus, t, true, 0.78);
          }
          if (stepInBar === 4 || stepInBar === 12) {
            triggerSnareClap(offline, beatBus, noiseBuf, t, true, 0.62);
          }
          // Crisp 8th hi-hats + signature 32nd-note trap roll on step 14-15 of every 2nd bar
          if (stepInBar % 2 === 0) {
            triggerHiHat(offline, beatBus, noiseBuf, t, stepInBar === 10, (s % 4 === 0 ? -0.25 : 0.25), 0.22);
          }
          if (barIdx % 2 === 1 && stepInBar >= 12 && stepInBar <= 15) {
            triggerHiHat(offline, beatBus, noiseBuf, t + sixteenth * 0.5, false, 0.3, 0.18);
          }
        } else if (isLoFi) {
          // Chill Boom-Bap Lo-Fi Groove
          if (stepInBar === 0 || stepInBar === 7 || stepInBar === 10) {
            triggerKick(offline, beatBus, t, false, 0.58);
          }
          if (stepInBar === 4 || stepInBar === 12) {
            triggerSnareClap(offline, beatBus, noiseBuf, t, false, 0.42);
          }
          if (stepInBar % 2 === 0) {
            triggerHiHat(offline, beatBus, noiseBuf, t, false, stepInBar % 4 === 0 ? -0.2 : 0.2, 0.13);
          }
        } else {
          // Driving Pop / Bollywood / Nasheed Groove
          if (stepInBar === 0 || stepInBar === 4 || stepInBar === 8 || stepInBar === 12 || (barIdx % 2 === 1 && stepInBar === 14)) {
            triggerKick(offline, beatBus, t, false, isSpiritual ? 0.45 : 0.66);
          }
          if (stepInBar === 4 || stepInBar === 12) {
            triggerSnareClap(offline, beatBus, noiseBuf, t, !isSpiritual, isSpiritual ? 0.28 : 0.48);
          }
          if (stepInBar % 2 === 0) {
            triggerHiHat(offline, beatBus, noiseBuf, t, stepInBar === 10, stepInBar % 4 === 0 ? -0.3 : 0.3, isSpiritual ? 0.11 : 0.18);
          }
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

export async function ensureFitImageDataUrl(
  dataUrl: string,
  maxChars = 190000
): Promise<string> {
  if (!dataUrl || dataUrl.length <= maxChars) return dataUrl;
  if (typeof window === 'undefined') return dataUrl.slice(0, maxChars);
  try {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Image load failed'));
      img.src = dataUrl;
    });
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 1024;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(img, 0, 0, 1024, 1024);
      const webp = canvas.toDataURL('image/webp', 0.88);
      if (webp.length <= maxChars) return webp;
      const jpeg = canvas.toDataURL('image/jpeg', 0.84);
      if (jpeg.length <= maxChars) return jpeg;
    }
  } catch {
    // Fallback below
  }
  return dataUrl.slice(0, maxChars);
}


// 100% Procedural Web Audio API synthesizer for MingleCraft 3D (zero external audio files)

class McSoundEngine {
  private ctx: AudioContext | null = null;
  muted = false;

  private ensureCtx(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (AC) {
        try {
          this.ctx = new AC();
        } catch {
          return null;
        }
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => undefined);
    }
    return this.ctx;
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType = 'triangle',
    gainVal = 0.12
  ) {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  private playNoise(duration: number, filterFreq: number, gainVal = 0.15) {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;

    const gain = ctx.createGain();
    const now = ctx.currentTime;
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
  }

  playStep() {
    this.playNoise(0.055, 320, 0.05);
  }

  playPlaceBlock() {
    this.playTone(190, 110, 0.08, 'square', 0.08);
    this.playNoise(0.05, 650, 0.06);
  }

  playBreakBlock() {
    this.playNoise(0.11, 520, 0.12);
    this.playTone(160, 75, 0.1, 'sawtooth', 0.07);
  }

  playPickup() {
    this.playTone(540, 920, 0.09, 'sine', 0.09);
  }

  playSwing() {
    this.playNoise(0.08, 1200, 0.05);
  }

  playHitMob() {
    this.playTone(220, 95, 0.11, 'sawtooth', 0.14);
    this.playNoise(0.07, 450, 0.1);
  }

  playPlayerHurt() {
    this.playTone(175, 70, 0.18, 'sawtooth', 0.16);
  }

  playCreeperHiss() {
    this.playNoise(0.75, 2400, 0.14);
  }

  playExplosion() {
    this.playNoise(0.65, 140, 0.32);
    this.playTone(110, 28, 0.55, 'sawtooth', 0.22);
  }

  playBow() {
    this.playTone(340, 150, 0.12, 'triangle', 0.1);
  }

  playEat() {
    this.playNoise(0.09, 900, 0.09);
  }

  playTeleport() {
    this.playTone(720, 220, 0.22, 'sine', 0.12);
  }
}

export const mcSound = new McSoundEngine();

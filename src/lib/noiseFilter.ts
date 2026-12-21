// Real-time Web Audio API Noise Cancellation pipeline for Voice & Video calls
// Combines hardware/browser DSP (noiseSuppression, echoCancellation, autoGainControl)
// with a 95Hz high-pass filter, 6.5kHz low-pass filter, dynamics compressor,
// and an adaptive RMS noise gate to cut fan/traffic/hiss noise cleanly.

export interface NoiseFilteredMicController {
  rawStream: MediaStream;
  rawAudioTrack: MediaStreamTrack | null;
  processedStream: MediaStream;
  processedAudioTrack: MediaStreamTrack | null;
  setEnabled: (enabled: boolean) => Promise<void>;
  setMuted: (muted: boolean) => void;
  getActiveAudioTrack: () => MediaStreamTrack | null;
  dispose: () => void;
}

export async function createNoiseFilteredMicStream(
  rawStream: MediaStream,
  initialEnabled = true
): Promise<NoiseFilteredMicController> {
  const rawAudioTrack = rawStream.getAudioTracks()[0] || null;
  let enabled = initialEnabled;
  let muted = false;
  let disposed = false;

  // Apply initial hardware DSP constraints cleanly
  if (rawAudioTrack) {
    try {
      await rawAudioTrack.applyConstraints({
        noiseSuppression: initialEnabled,
        echoCancellation: initialEnabled,
        autoGainControl: initialEnabled,
      });
    } catch {
      // Some devices/browsers don't allow dynamic constraint changes
    }
  }

  let ctx: AudioContext | null = null;
  let source: MediaStreamAudioSourceNode | null = null;
  let highPass: BiquadFilterNode | null = null;
  let lowPass: BiquadFilterNode | null = null;
  let compressor: DynamicsCompressorNode | null = null;
  let gateGain: GainNode | null = null;
  let analyser: AnalyserNode | null = null;
  let dest: MediaStreamAudioDestinationNode | null = null;
  let gateTimer: number | null = null;
  let processedAudioTrack: MediaStreamTrack | null = null;

  const AudioCtx =
    typeof window !== 'undefined'
      ? window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      : undefined;

  if (rawAudioTrack && AudioCtx) {
    try {
      ctx = new AudioCtx();
      if (ctx.state === 'suspended') {
        await ctx.resume().catch(() => {});
      }

      source = ctx.createMediaStreamSource(new MediaStream([rawAudioTrack]));

      // 1) Cut low-frequency AC/fan/wind/traffic rumble below 95Hz
      highPass = ctx.createBiquadFilter();
      highPass.type = 'highpass';
      highPass.frequency.value = initialEnabled ? 95 : 10;
      highPass.Q.value = 0.707;

      // 2) Gently attenuate harsh high-frequency static/hiss above 6.5kHz
      lowPass = ctx.createBiquadFilter();
      lowPass.type = 'lowpass';
      lowPass.frequency.value = initialEnabled ? 6500 : 20000;
      lowPass.Q.value = 0.707;

      // 3) Smooth voice clarity & suppress sudden background claps/spikes
      compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = initialEnabled ? -26 : 0;
      compressor.knee.value = 24;
      compressor.ratio.value = initialEnabled ? 4 : 1;
      compressor.attack.value = 0.005;
      compressor.release.value = 0.16;

      // 4) Adaptive RMS noise gate (ducks floor hiss during silence)
      analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.75;

      gateGain = ctx.createGain();
      gateGain.gain.value = 1;

      dest = ctx.createMediaStreamDestination();

      source.connect(highPass);
      highPass.connect(lowPass);
      lowPass.connect(compressor);
      compressor.connect(analyser);
      analyser.connect(gateGain);
      gateGain.connect(dest);

      processedAudioTrack = dest.stream.getAudioTracks()[0] || null;
      if (processedAudioTrack) {
        processedAudioTrack.enabled = !muted;
      }

      const samples = new Uint8Array(analyser.frequencyBinCount);
      gateTimer = window.setInterval(() => {
        if (disposed || !ctx || !analyser || !gateGain) return;
        if (!enabled) {
          gateGain.gain.setTargetAtTime(1, ctx.currentTime, 0.04);
          return;
        }
        analyser.getByteTimeDomainData(samples);
        let sumSq = 0;
        for (let i = 0; i < samples.length; i++) {
          const norm = (samples[i] - 128) / 128;
          sumSq += norm * norm;
        }
        const rms = Math.sqrt(sumSq / samples.length);
        // Open smoothly for speech (rms >= 0.018), gently attenuate steady background hiss
        const targetGain = rms >= 0.018 ? 1.0 : rms >= 0.009 ? 0.45 : 0.12;
        const timeConst = targetGain > gateGain.gain.value ? 0.015 : 0.08;
        gateGain.gain.setTargetAtTime(targetGain, ctx.currentTime, timeConst);
      }, 45);
    } catch {
      // Fallback cleanly to raw mic track if AudioContext is unavailable
      processedAudioTrack = null;
    }
  }

  const processedStream = new MediaStream();
  if (processedAudioTrack) {
    processedStream.addTrack(processedAudioTrack);
  } else if (rawAudioTrack) {
    processedStream.addTrack(rawAudioTrack);
  }
  rawStream.getVideoTracks().forEach((vt) => processedStream.addTrack(vt));

  const setEnabled = async (next: boolean) => {
    enabled = next;
    if (rawAudioTrack) {
      try {
        await rawAudioTrack.applyConstraints({
          noiseSuppression: next,
          echoCancellation: next,
          autoGainControl: next,
        });
      } catch {
        // Ignore unsupported constraint updates
      }
    }
    if (ctx && highPass && lowPass && compressor && gateGain && !disposed) {
      if (ctx.state === 'suspended') {
        await ctx.resume().catch(() => {});
      }
      const now = ctx.currentTime;
      highPass.frequency.setTargetAtTime(next ? 95 : 10, now, 0.03);
      lowPass.frequency.setTargetAtTime(next ? 6500 : 20000, now, 0.03);
      compressor.threshold.setTargetAtTime(next ? -26 : 0, now, 0.03);
      compressor.ratio.setTargetAtTime(next ? 4 : 1, now, 0.03);
      if (!next) {
        gateGain.gain.setTargetAtTime(1, now, 0.03);
      }
    }
  };

  const setMuted = (nextMuted: boolean) => {
    muted = nextMuted;
    if (processedAudioTrack) processedAudioTrack.enabled = !nextMuted;
    if (rawAudioTrack) rawAudioTrack.enabled = !nextMuted;
  };

  const getActiveAudioTrack = () => processedAudioTrack || rawAudioTrack;

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    if (gateTimer !== null) {
      window.clearInterval(gateTimer);
      gateTimer = null;
    }
    try {
      source?.disconnect();
      highPass?.disconnect();
      lowPass?.disconnect();
      compressor?.disconnect();
      analyser?.disconnect();
      gateGain?.disconnect();
      dest?.disconnect();
    } catch {
      // Ignore disconnect errors
    }
    processedAudioTrack?.stop();
    if (ctx && ctx.state !== 'closed') {
      ctx.close().catch(() => {});
    }
  };

  return {
    rawStream,
    rawAudioTrack,
    processedStream,
    processedAudioTrack,
    setEnabled,
    setMuted,
    getActiveAudioTrack,
    dispose,
  };
}

import * as Tone from 'tone';
import { TypedEventBus } from './EventBus';

export interface AudioEngineEvents {
  unlocked: boolean;
  metronomeChange: { enabled: boolean; bpm: number; beat: number };
}

export class AudioEngine {
  readonly events = new TypedEventBus<AudioEngineEvents>();

  private unlocked = false;
  private initialized = false;

  private inputBus: Tone.Gain | null = null;
  private compressor: Tone.Compressor | null = null;
  private delay: Tone.FeedbackDelay | null = null;
  private reverb: Tone.Reverb | null = null;
  private masterGain: Tone.Gain | null = null;
  private limiter: Tone.Limiter | null = null;
  private meter: Tone.Meter | null = null;
  private waveform: Tone.Waveform | null = null;
  private mediaDest: MediaStreamAudioDestinationNode | null = null;

  private metroSynth: Tone.MembraneSynth | null = null;
  private metroTimer: number | null = null;
  private metroEnabled = false;
  private metroBpm = 100;
  private metroBeat = 0;

  private masterVolume = 0.85;
  private expressionVolume = 1.0;
  private reverbWet = 0.24;
  private delayWet = 0.0;

  isUnlocked(): boolean {
    return this.unlocked && Tone.getContext().state === 'running';
  }

  ensureGraph(): Tone.Gain {
    if (this.initialized && this.inputBus) {
      return this.inputBus;
    }

    this.inputBus = new Tone.Gain(1);
    this.compressor = new Tone.Compressor({
      threshold: -18,
      ratio: 3,
      attack: 0.01,
      release: 0.18,
    });
    this.delay = new Tone.FeedbackDelay({
      delayTime: this.computeEighthNoteSec(),
      feedback: 0.34,
      wet: this.delayWet,
    });
    this.reverb = new Tone.Reverb({
      decay: 2.2,
      preDelay: 0.015,
      wet: this.reverbWet,
    });
    this.masterGain = new Tone.Gain(this.computeEffectiveGain());
    this.limiter = new Tone.Limiter(-1);
    this.meter = new Tone.Meter({ smoothing: 0.8 });
    this.waveform = new Tone.Waveform(64);

    this.inputBus.chain(
      this.compressor,
      this.delay,
      this.reverb,
      this.masterGain,
      this.limiter,
      this.meter,
      Tone.getDestination(),
    );
    this.limiter.connect(this.waveform);

    const rawCtx = Tone.getContext().rawContext as AudioContext;
    if (typeof rawCtx.createMediaStreamDestination === 'function') {
      this.mediaDest = rawCtx.createMediaStreamDestination();
      this.limiter.connect(this.mediaDest);
    }

    this.metroSynth = new Tone.MembraneSynth({
      pitchDecay: 0.008,
      octaves: 2,
      envelope: { attack: 0.001, decay: 0.045, sustain: 0, release: 0.02 },
    });
    this.metroSynth.volume.value = -14;
    this.metroSynth.connect(this.masterGain);

    this.initialized = true;
    return this.inputBus;
  }

  async unlock(): Promise<boolean> {
    try {
      this.ensureGraph();
      await Tone.start();
      const running = Tone.getContext().state === 'running';
      this.unlocked = running;
      this.events.emit('unlocked', running);
      return running;
    } catch {
      this.unlocked = false;
      this.events.emit('unlocked', false);
      return false;
    }
  }

  setMasterVolume(volume: number): void {
    this.masterVolume = Math.min(1, Math.max(0, volume));
    this.applyGain();
  }

  getMasterVolume(): number {
    return this.masterVolume;
  }

  setExpressionVolume(volume: number): void {
    this.expressionVolume = Math.min(1, Math.max(0.1, volume));
    this.applyGain();
  }

  setReverbWet(wet: number): void {
    this.reverbWet = Math.min(0.85, Math.max(0, wet));
    if (this.reverb) {
      this.reverb.wet.rampTo(this.reverbWet, 0.05);
    }
  }

  getReverbWet(): number {
    return this.reverbWet;
  }

  setDelayWet(wet: number): void {
    this.delayWet = Math.min(0.55, Math.max(0, wet));
    if (this.delay) {
      this.delay.wet.rampTo(this.delayWet, 0.05);
    }
  }

  getDelayWet(): number {
    return this.delayWet;
  }

  private computeEighthNoteSec(): number {
    return Math.min(1, Math.max(0.12, 60 / this.metroBpm / 2));
  }

  isMetronomeEnabled(): boolean {
    return this.metroEnabled;
  }

  getMetronomeBpm(): number {
    return this.metroBpm;
  }

  getMetronomeBeat(): number {
    return this.metroBeat;
  }

  async setMetronomeEnabled(enabled: boolean): Promise<void> {
    if (enabled && !this.isUnlocked()) {
      await this.unlock();
    }
    this.metroEnabled = enabled;
    this.restartMetronomeLoop();
  }

  setMetronomeBpm(bpm: number): void {
    this.metroBpm = Math.min(180, Math.max(60, Math.round(bpm)));
    if (this.delay) {
      this.delay.delayTime.rampTo(this.computeEighthNoteSec(), 0.08);
    }
    if (this.metroEnabled) {
      this.restartMetronomeLoop();
    } else {
      this.events.emit('metronomeChange', {
        enabled: this.metroEnabled,
        bpm: this.metroBpm,
        beat: this.metroBeat,
      });
    }
  }

  private restartMetronomeLoop(): void {
    if (this.metroTimer !== null) {
      window.clearInterval(this.metroTimer);
      this.metroTimer = null;
    }
    if (!this.metroEnabled) {
      this.metroBeat = 0;
      this.events.emit('metronomeChange', {
        enabled: false,
        bpm: this.metroBpm,
        beat: 0,
      });
      return;
    }

    this.metroBeat = 0;
    const tick = () => {
      this.metroBeat = (this.metroBeat % 4) + 1;
      if (this.metroSynth && this.isUnlocked()) {
        const pitch = this.metroBeat === 1 ? 'C6' : 'G5';
        const vel = this.metroBeat === 1 ? 0.9 : 0.55;
        this.metroSynth.triggerAttackRelease(pitch, '32n', Tone.now(), vel);
      }
      this.events.emit('metronomeChange', {
        enabled: true,
        bpm: this.metroBpm,
        beat: this.metroBeat,
      });
    };

    tick();
    const intervalMs = Math.round(60000 / this.metroBpm);
    this.metroTimer = window.setInterval(tick, intervalMs);
  }

  getRecordableStream(): MediaStream | null {
    this.ensureGraph();
    return this.mediaDest?.stream ?? null;
  }

  getWaveformSamples(): Float32Array | null {
    if (!this.waveform || !this.isUnlocked()) return null;
    return this.waveform.getValue();
  }

  getOutputLevelNormalized(): number {
    if (!this.meter || !this.isUnlocked()) return 0;
    const val = this.meter.getValue();
    const db = Array.isArray(val) ? Math.max(...val) : val;
    if (!Number.isFinite(db) || db <= -60) return 0;
    return Math.min(1, Math.max(0, (db + 60) / 60));
  }

  dispose(): void {
    if (this.metroTimer !== null) {
      window.clearInterval(this.metroTimer);
      this.metroTimer = null;
    }
    this.metroSynth?.dispose();
    this.inputBus?.dispose();
    this.compressor?.dispose();
    this.delay?.dispose();
    this.reverb?.dispose();
    this.masterGain?.dispose();
    this.limiter?.dispose();
    this.meter?.dispose();
    this.waveform?.dispose();
    this.metroSynth = null;
    this.inputBus = null;
    this.compressor = null;
    this.delay = null;
    this.reverb = null;
    this.masterGain = null;
    this.limiter = null;
    this.meter = null;
    this.waveform = null;
    this.mediaDest = null;
    this.initialized = false;
    this.unlocked = false;
    this.events.clear();
  }

  private computeEffectiveGain(): number {
    return this.masterVolume * this.expressionVolume;
  }

  private applyGain(): void {
    if (this.masterGain) {
      this.masterGain.gain.rampTo(this.computeEffectiveGain(), 0.04);
    }
  }
}

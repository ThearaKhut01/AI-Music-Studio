import * as Tone from 'tone';
import { CLASSICAL_SCORES, type ClassicalScore, type OrchestraSection } from './scores';

export type MaestroModeId = ClassicalScore['id'] | 'free-improvise';

export interface OrchestraPlaybackState {
  scoreId: MaestroModeId;
  isPlaying: boolean;
  bpm: number;
  currentBeatInBar: number;
  beatsPerBar: 4 | 3;
  stepIndex: number;
  totalSteps: number;
  sectionLevels: Record<OrchestraSection, number>;
  currentChordLabel?: string;
}

interface ImprovPaletteEntry {
  label: string;
  strings: string[];
  brass: string[];
  timpani: string;
  melodyPool: string[];
}

const CINEMATIC_PALETTE: ImprovPaletteEntry[] = [
  { label: 'C maj9', strings: ['C4', 'E4', 'G4', 'D5'], brass: ['C3', 'G3'], timpani: 'C2', melodyPool: ['E5', 'G5', 'B5', 'D6'] },
  { label: 'A min9', strings: ['A3', 'E4', 'G4', 'B4'], brass: ['A2', 'E3'], timpani: 'A1', melodyPool: ['C5', 'E5', 'G5', 'A5'] },
  { label: 'F maj7', strings: ['F3', 'C4', 'E4', 'A4'], brass: ['F2', 'C3'], timpani: 'F1', melodyPool: ['A4', 'C5', 'E5', 'G5'] },
  { label: 'G sus4', strings: ['G3', 'C4', 'D4', 'G4'], brass: ['G2', 'D3'], timpani: 'G1', melodyPool: ['B4', 'D5', 'G5', 'A5'] },
  { label: 'E min7', strings: ['E3', 'B3', 'D4', 'G4'], brass: ['E2', 'B2'], timpani: 'E1', melodyPool: ['G4', 'B4', 'D5', 'E5'] },
  { label: 'D min9', strings: ['D3', 'A3', 'C4', 'E4'], brass: ['D2', 'A2'], timpani: 'D1', melodyPool: ['F4', 'A4', 'C5', 'E5'] },
  { label: 'G7', strings: ['G3', 'B3', 'D4', 'F4'], brass: ['G2', 'D3'], timpani: 'G1', melodyPool: ['B4', 'D5', 'F5', 'G5'] },
];

export class OrchestraEngine {
  private score: ClassicalScore = CLASSICAL_SCORES[0];
  private modeId: MaestroModeId = CLASSICAL_SCORES[0].id;
  private currentChordLabel: string | undefined = undefined;
  private lastImprovTriggerMs = 0;
  private unlocked = false;
  private initialized = false;

  private masterGain: Tone.Gain | null = null;
  private reverb: Tone.Reverb | null = null;
  private limiter: Tone.Limiter | null = null;

  private stringsSynth: Tone.PolySynth<Tone.Synth> | null = null;
  private stringsFilter: Tone.Filter | null = null;
  private woodwindsSynth: Tone.PolySynth<Tone.Synth> | null = null;
  private brassSynth: Tone.PolySynth<Tone.FMSynth> | null = null;
  private brassFilter: Tone.Filter | null = null;
  private timpaniSynth: Tone.MembraneSynth | null = null;

  private isPlaying = false;
  private bpm = 112;
  private dynamics = 0.65;
  private stepIndex = 0;
  private beatAccumulator = 0;
  private totalBeatsPlayed = 0;
  private lastTickMs = 0;
  private tickTimer: number | null = null;

  private sectionLevels: Record<OrchestraSection, number> = {
    strings: 0,
    woodwinds: 0,
    brass: 0,
    timpani: 0,
  };

  getScore(): ClassicalScore {
    return this.score;
  }

  setScore(modeId: MaestroModeId): ClassicalScore {
    this.modeId = modeId;
    this.currentChordLabel = undefined;
    const found =
      modeId === 'free-improvise'
        ? this.score
        : (CLASSICAL_SCORES.find((s) => s.id === modeId) ?? CLASSICAL_SCORES[0]);
    this.score = found;
    this.bpm = modeId === 'free-improvise' ? 104 : found.baseBpm;
    this.stepIndex = 0;
    this.beatAccumulator = 0;
    this.totalBeatsPlayed = 0;
    this.releaseAllVoices();
    return found;
  }

  async unlock(): Promise<boolean> {
    try {
      this.ensureGraph();
      await Tone.start();
      this.unlocked = Tone.getContext().state === 'running';
      return this.unlocked;
    } catch {
      this.unlocked = false;
      return false;
    }
  }

  isUnlocked(): boolean {
    return this.unlocked && Tone.getContext().state === 'running';
  }

  private ensureGraph(): void {
    if (this.initialized) return;

    this.masterGain = new Tone.Gain(0.55);
    this.reverb = new Tone.Reverb({ decay: 3.2, preDelay: 0.025, wet: 0.36 });
    this.limiter = new Tone.Limiter(-1);
    this.masterGain.chain(this.reverb, this.limiter, Tone.getDestination());

    // Strings: warm bowed ensemble
    this.stringsFilter = new Tone.Filter({ type: 'lowpass', frequency: 2400, rolloff: -12 });
    this.stringsSynth = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: 'fatsawtooth', count: 3, spread: 16 },
      envelope: { attack: 0.08, decay: 0.25, sustain: 0.72, release: 0.55 },
    });
    this.stringsSynth.maxPolyphony = 12;
    this.stringsSynth.volume.value = -9;
    this.stringsSynth.connect(this.stringsFilter);
    this.stringsFilter.connect(this.masterGain);

    // Woodwinds: clear flute/clarinet upper voice
    this.woodwindsSynth = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: 'triangle' },
      envelope: { attack: 0.04, decay: 0.15, sustain: 0.65, release: 0.32 },
    });
    this.woodwindsSynth.maxPolyphony = 8;
    this.woodwindsSynth.volume.value = -11;
    this.woodwindsSynth.connect(this.masterGain);

    // Brass: warm resonant horn ensemble
    this.brassFilter = new Tone.Filter({ type: 'lowpass', frequency: 1900, rolloff: -24 });
    this.brassSynth = new Tone.PolySynth(Tone.FMSynth, {
      harmonicity: 1.5,
      modulationIndex: 2.0,
      oscillator: { type: 'sawtooth' },
      envelope: { attack: 0.06, decay: 0.22, sustain: 0.62, release: 0.42 },
      modulation: { type: 'sine' },
      modulationEnvelope: { attack: 0.05, decay: 0.2, sustain: 0.3, release: 0.25 },
    });
    this.brassSynth.maxPolyphony = 10;
    this.brassSynth.volume.value = -10;
    this.brassSynth.connect(this.brassFilter);
    this.brassFilter.connect(this.masterGain);

    // Timpani: deep orchestral kettledrum
    this.timpaniSynth = new Tone.MembraneSynth({
      pitchDecay: 0.055,
      octaves: 3,
      oscillator: { type: 'sine' },
      envelope: { attack: 0.004, decay: 0.45, sustain: 0.02, release: 0.35 },
    });
    this.timpaniSynth.volume.value = -6;
    this.timpaniSynth.connect(this.masterGain);

    this.initialized = true;
  }

  /**
   * Smoothly updates conducting tempo, left-hand dynamics, and active conducting state.
   * Uses Tone.js rampTo() for click-free volume interpolation.
   */
  updateConducting(
    bpm: number,
    dynamicsNormalized: number,
    isConducting: boolean,
    batonTip?: { x: number; y: number } | null,
    ictusTriggered = false,
  ): void {
    this.bpm = Math.min(195, Math.max(52, bpm));
    this.dynamics = Math.min(1, Math.max(0, dynamicsNormalized));

    if (this.masterGain) {
      // Smoothly map pp (0.14) .. ff (1.0), or smoothly soften to 0.0 when paused/holding
      const targetGain = isConducting ? 0.14 + this.dynamics * 0.86 : 0.0;
      this.masterGain.gain.rampTo(targetGain, isConducting ? 0.12 : 0.28);
    }

    if (this.modeId === 'free-improvise') {
      if (isConducting && this.isUnlocked()) {
        if (!this.isPlaying) {
          this.ensureGraph();
          this.isPlaying = true;
          this.lastTickMs = performance.now();
          this.tickTimer = window.setInterval(() => this.tick(), 20);
        }
        if (batonTip) {
          const nowMs = performance.now();
          const minIntervalMs = Math.max(220, Math.round(60000 / this.bpm));
          if (ictusTriggered || nowMs - this.lastImprovTriggerMs >= minIntervalMs) {
            this.lastImprovTriggerMs = nowMs;
            this.triggerImprovisedGesture(batonTip.x, batonTip.y, ictusTriggered);
          }
        }
      } else if (!isConducting && this.isPlaying) {
        this.pauseLoop();
      }
      return;
    }

    if (isConducting && !this.isPlaying && this.isUnlocked()) {
      this.startLoop();
    } else if (!isConducting && this.isPlaying) {
      this.pauseLoop();
    }
  }

  private triggerImprovisedGesture(nx: number, ny: number, strongBeat: boolean): void {
    if (!this.isUnlocked()) return;
    const idx = Math.min(
      CINEMATIC_PALETTE.length - 1,
      Math.max(0, Math.floor(nx * CINEMATIC_PALETTE.length)),
    );
    const palette = CINEMATIC_PALETTE[idx];
    this.currentChordLabel = palette.label;

    const now = Tone.now();
    const durSec = Math.max(0.35, (60 / this.bpm) * 1.1);
    const vel = 0.42 + this.dynamics * 0.58;

    // Lush strings swell on every phrase
    this.stringsSynth?.triggerAttackRelease(palette.strings, durSec, now, vel);
    this.sectionLevels.strings = Math.min(1, 0.5 + this.dynamics * 0.5);

    // Woodwinds melody note controlled by baton vertical height (higher hand = higher pitch)
    const heightNorm = Math.min(1, Math.max(0, 1 - ny));
    const melIdx = Math.min(
      palette.melodyPool.length - 1,
      Math.max(0, Math.floor(heightNorm * palette.melodyPool.length)),
    );
    this.woodwindsSynth?.triggerAttackRelease(
      [palette.melodyPool[melIdx]],
      durSec * 0.75,
      now,
      vel * 0.9,
    );
    this.sectionLevels.woodwinds = Math.min(1, 0.5 + this.dynamics * 0.5);

    // Strong downward ictus or fortissimo dynamics bring in heroic Brass & Timpani
    if (strongBeat || this.dynamics >= 0.72) {
      this.brassSynth?.triggerAttackRelease(palette.brass, durSec * 0.85, now, vel * 0.9);
      this.sectionLevels.brass = Math.min(1, 0.55 + this.dynamics * 0.45);
    }
    if (strongBeat) {
      this.timpaniSynth?.triggerAttackRelease(palette.timpani, '8n', now, Math.min(1, vel * 1.05));
      this.sectionLevels.timpani = Math.min(1, 0.65 + this.dynamics * 0.35);
    }
  }

  private startLoop(): void {
    if (this.isPlaying) return;
    this.ensureGraph();
    this.isPlaying = true;
    this.lastTickMs = performance.now();

    // Immediately trigger current step on resume for responsive baton feel
    if (this.beatAccumulator === 0) {
      this.triggerCurrentStep();
    }

    this.tickTimer = window.setInterval(() => {
      this.tick();
    }, 20);
  }

  private pauseLoop(): void {
    this.isPlaying = false;
    if (this.tickTimer !== null) {
      window.clearInterval(this.tickTimer);
      this.tickTimer = null;
    }
    this.releaseAllVoices();
  }

  stop(): void {
    this.pauseLoop();
    this.stepIndex = 0;
    this.beatAccumulator = 0;
    this.totalBeatsPlayed = 0;
    this.sectionLevels = { strings: 0, woodwinds: 0, brass: 0, timpani: 0 };
  }

  private tick(): void {
    const now = performance.now();
    const dtSec = Math.min(0.1, Math.max(0.001, (now - this.lastTickMs) / 1000));
    this.lastTickMs = now;

    // Smooth visual decay of section glow levels
    const decay = Math.exp(-dtSec * 3.8);
    this.sectionLevels.strings *= decay;
    this.sectionLevels.woodwinds *= decay;
    this.sectionLevels.brass *= decay;
    this.sectionLevels.timpani *= decay;

    if (!this.isPlaying || this.modeId === 'free-improvise') return;

    const deltaBeats = (dtSec * this.bpm) / 60;
    this.beatAccumulator += deltaBeats;
    this.totalBeatsPlayed += deltaBeats;

    const currentStep = this.score.steps[this.stepIndex];
    if (!currentStep) return;

    if (this.beatAccumulator >= currentStep.beats) {
      this.beatAccumulator -= currentStep.beats;
      this.stepIndex = (this.stepIndex + 1) % this.score.steps.length;
      this.triggerCurrentStep();
    }
  }

  private triggerCurrentStep(): void {
    if (!this.isUnlocked()) return;
    const step = this.score.steps[this.stepIndex];
    if (!step) return;

    const now = Tone.now();
    const stepDurSec = Math.max(0.12, (step.beats * 60) / this.bpm * 0.92);
    const vel = 0.45 + this.dynamics * 0.55;

    if (step.strings && step.strings.length > 0 && this.stringsSynth) {
      this.stringsSynth.triggerAttackRelease(step.strings, stepDurSec, now, vel);
      this.sectionLevels.strings = Math.min(1, 0.45 + this.dynamics * 0.55);
    }
    if (step.woodwinds && step.woodwinds.length > 0 && this.woodwindsSynth) {
      this.woodwindsSynth.triggerAttackRelease(step.woodwinds, stepDurSec * 0.85, now, vel * 0.85);
      this.sectionLevels.woodwinds = Math.min(1, 0.45 + this.dynamics * 0.55);
    }
    if (step.brass && step.brass.length > 0 && this.brassSynth) {
      this.brassSynth.triggerAttackRelease(step.brass, stepDurSec * 0.9, now, vel * 0.9);
      this.sectionLevels.brass = Math.min(1, 0.45 + this.dynamics * 0.55);
    }
    if (step.timpani && this.timpaniSynth) {
      this.timpaniSynth.triggerAttackRelease(step.timpani, '8n', now, Math.min(1, vel * 1.05));
      this.sectionLevels.timpani = Math.min(1, 0.55 + this.dynamics * 0.45);
    }
  }

  getState(): OrchestraPlaybackState {
    const currentBeatInBar =
      (Math.floor(this.totalBeatsPlayed) % this.score.beatsPerBar) + 1;
    return {
      scoreId: this.modeId,
      isPlaying: this.isPlaying,
      bpm: Math.round(this.bpm),
      currentBeatInBar,
      beatsPerBar: this.score.beatsPerBar,
      stepIndex: this.stepIndex,
      totalSteps: this.score.steps.length,
      sectionLevels: { ...this.sectionLevels },
      currentChordLabel: this.currentChordLabel,
    };
  }

  private releaseAllVoices(): void {
    const now = Tone.now();
    this.stringsSynth?.releaseAll(now);
    this.woodwindsSynth?.releaseAll(now);
    this.brassSynth?.releaseAll(now);
  }

  dispose(): void {
    this.stop();
    this.stringsSynth?.dispose();
    this.stringsFilter?.dispose();
    this.woodwindsSynth?.dispose();
    this.brassSynth?.dispose();
    this.brassFilter?.dispose();
    this.timpaniSynth?.dispose();
    this.masterGain?.dispose();
    this.reverb?.dispose();
    this.limiter?.dispose();
    this.stringsSynth = null;
    this.stringsFilter = null;
    this.woodwindsSynth = null;
    this.brassSynth = null;
    this.brassFilter = null;
    this.timpaniSynth = null;
    this.masterGain = null;
    this.reverb = null;
    this.limiter = null;
    this.initialized = false;
  }
}

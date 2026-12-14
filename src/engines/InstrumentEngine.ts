import * as Tone from 'tone';
import { AudioEngine } from './AudioEngine';
import { TypedEventBus } from './EventBus';
import type { InstrumentId, NoteEvent } from './types';

export interface InstrumentEngineEvents {
  noteOn: NoteEvent;
  noteOff: { note: string; midi: number; timestampMs: number };
  activeNotesChanged: string[];
  instrumentChanged: InstrumentId;
}

interface DrumVoices {
  kick: Tone.MembraneSynth;
  tom: Tone.MembraneSynth;
  snare: Tone.NoiseSynth;
  clap: Tone.NoiseSynth;
  clapFilter: Tone.Filter;
  hihatFilter: Tone.Filter;
  hihatClosedNoise: Tone.NoiseSynth;
  hihatOpenNoise: Tone.NoiseSynth;
  hihatClosedMetal: Tone.MetalSynth;
  hihatOpenMetal: Tone.MetalSynth;
}

export class InstrumentEngine {
  readonly events = new TypedEventBus<InstrumentEngineEvents>();

  private readonly audioEngine: AudioEngine;
  private instrumentId: InstrumentId = 'air-piano';

  private pianoSynth: Tone.PolySynth<Tone.FMSynth> | null = null;
  private pianoFilter: Tone.Filter | null = null;

  private leadSynth: Tone.PolySynth<Tone.Synth> | null = null;
  private synthFilter: Tone.Filter | null = null;
  private synthFilterNormalized = 0.65;

  private bassSynth: Tone.PolySynth<Tone.MonoSynth> | null = null;

  private drums: DrumVoices | null = null;
  private drumFlashTimers = new Map<string, number>();

  private heldNotes = new Set<string>();
  private sustainedNotes = new Set<string>();
  private noteMidiMap = new Map<string, number>();
  private sustainActive = false;

  constructor(audioEngine: AudioEngine) {
    this.audioEngine = audioEngine;
  }

  getInstrumentId(): InstrumentId {
    return this.instrumentId;
  }

  setInstrument(next: InstrumentId): void {
    if (this.instrumentId === next) return;
    this.releaseAll();
    this.instrumentId = next;
    this.events.emit('instrumentChanged', next);
  }

  getSynthFilterNormalized(): number {
    return this.synthFilterNormalized;
  }

  setSynthFilterNormalized(norm: number): void {
    const clamped = Math.min(1, Math.max(0, norm));
    this.synthFilterNormalized = clamped;
    if (this.synthFilter) {
      // Logarithmic cutoff sweep from 280Hz (bottom) to 6800Hz (top)
      const freq = 280 * Math.pow(6800 / 280, clamped);
      this.synthFilter.frequency.rampTo(freq, 0.04);
    }
  }

  getActiveNotes(): string[] {
    const all = new Set<string>([...this.heldNotes, ...this.sustainedNotes]);
    return Array.from(all);
  }

  isSustainActive(): boolean {
    return this.sustainActive;
  }

  private ensurePiano(): Tone.PolySynth<Tone.FMSynth> {
    if (this.pianoSynth) return this.pianoSynth;
    const bus = this.audioEngine.ensureGraph();
    this.pianoFilter = new Tone.Filter({
      type: 'lowpass',
      frequency: 4200,
      rolloff: -12,
      Q: 0.7,
    });
    this.pianoSynth = new Tone.PolySynth(Tone.FMSynth, {
      harmonicity: 2,
      modulationIndex: 2.4,
      oscillator: { type: 'sine' },
      envelope: { attack: 0.008, decay: 0.9, sustain: 0.28, release: 0.65 },
      modulation: { type: 'triangle' },
      modulationEnvelope: { attack: 0.005, decay: 0.22, sustain: 0.05, release: 0.25 },
    });
    this.pianoSynth.maxPolyphony = 16;
    this.pianoSynth.volume.value = -5;
    this.pianoSynth.connect(this.pianoFilter);
    this.pianoFilter.connect(bus);
    return this.pianoSynth;
  }

  private ensureSynth(): Tone.PolySynth<Tone.Synth> {
    if (this.leadSynth) return this.leadSynth;
    const bus = this.audioEngine.ensureGraph();
    const initialFreq = 280 * Math.pow(6800 / 280, this.synthFilterNormalized);
    this.synthFilter = new Tone.Filter({
      type: 'lowpass',
      frequency: initialFreq,
      rolloff: -24,
      Q: 3.2,
    });
    this.leadSynth = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: 'fatsawtooth', count: 3, spread: 18 },
      envelope: { attack: 0.025, decay: 0.35, sustain: 0.65, release: 0.75 },
    });
    this.leadSynth.maxPolyphony = 12;
    this.leadSynth.volume.value = -9;
    this.leadSynth.connect(this.synthFilter);
    this.synthFilter.connect(bus);
    return this.leadSynth;
  }

  private ensureBass(): Tone.PolySynth<Tone.MonoSynth> {
    if (this.bassSynth) return this.bassSynth;
    const bus = this.audioEngine.ensureGraph();
    this.bassSynth = new Tone.PolySynth(Tone.MonoSynth, {
      oscillator: { type: 'sawtooth' },
      filter: { Q: 2.2, type: 'lowpass', rolloff: -24 },
      envelope: { attack: 0.006, decay: 0.35, sustain: 0.5, release: 0.28 },
      filterEnvelope: {
        attack: 0.006,
        decay: 0.24,
        sustain: 0.22,
        release: 0.2,
        baseFrequency: 110,
        octaves: 3.1,
      },
    });
    this.bassSynth.maxPolyphony = 6;
    this.bassSynth.volume.value = -6;
    this.bassSynth.connect(bus);
    return this.bassSynth;
  }

  private ensureDrums(): DrumVoices {
    if (this.drums) return this.drums;
    const bus = this.audioEngine.ensureGraph();

    const kick = new Tone.MembraneSynth({
      pitchDecay: 0.045,
      octaves: 6,
      oscillator: { type: 'sine' },
      envelope: { attack: 0.002, decay: 0.32, sustain: 0.01, release: 0.25 },
    });
    kick.volume.value = -2;
    kick.connect(bus);

    const tom = new Tone.MembraneSynth({
      pitchDecay: 0.04,
      octaves: 3,
      oscillator: { type: 'sine' },
      envelope: { attack: 0.003, decay: 0.26, sustain: 0.01, release: 0.22 },
    });
    tom.volume.value = -4;
    tom.connect(bus);

    const snare = new Tone.NoiseSynth({
      noise: { type: 'white' },
      envelope: { attack: 0.002, decay: 0.16, sustain: 0, release: 0.08 },
    });
    snare.volume.value = -6;
    snare.connect(bus);

    const clapFilter = new Tone.Filter({ type: 'bandpass', frequency: 1400, Q: 1.4 });
    const clap = new Tone.NoiseSynth({
      noise: { type: 'pink' },
      envelope: { attack: 0.004, decay: 0.14, sustain: 0, release: 0.09 },
    });
    clap.volume.value = -5;
    clap.connect(clapFilter);
    clapFilter.connect(bus);

    const hihatFilter = new Tone.Filter({
      type: 'highpass',
      frequency: 6500,
      rolloff: -12,
    });
    hihatFilter.connect(bus);

    const hihatClosedNoise = new Tone.NoiseSynth({
      noise: { type: 'white' },
      envelope: { attack: 0.001, decay: 0.055, sustain: 0, release: 0.02 },
    });
    hihatClosedNoise.volume.value = -5;
    hihatClosedNoise.connect(hihatFilter);

    const hihatOpenNoise = new Tone.NoiseSynth({
      noise: { type: 'white' },
      envelope: { attack: 0.002, decay: 0.38, sustain: 0, release: 0.14 },
    });
    hihatOpenNoise.volume.value = -4;
    hihatOpenNoise.connect(hihatFilter);

    const hihatClosedMetal = new Tone.MetalSynth({
      envelope: { attack: 0.001, decay: 0.05, release: 0.02 },
      harmonicity: 5.1,
      modulationIndex: 32,
      resonance: 4800,
      octaves: 1.5,
    });
    hihatClosedMetal.volume.value = -10;
    hihatClosedMetal.connect(hihatFilter);

    const hihatOpenMetal = new Tone.MetalSynth({
      envelope: { attack: 0.001, decay: 0.34, release: 0.12 },
      harmonicity: 5.1,
      modulationIndex: 32,
      resonance: 4800,
      octaves: 1.5,
    });
    hihatOpenMetal.volume.value = -10;
    hihatOpenMetal.connect(hihatFilter);

    this.drums = {
      kick,
      tom,
      snare,
      clap,
      clapFilter,
      hihatFilter,
      hihatClosedNoise,
      hihatOpenNoise,
      hihatClosedMetal,
      hihatOpenMetal,
    };
    return this.drums;
  }

  noteOn(
    note: string,
    midi: number,
    velocity = 0.8,
    source: 'air' | 'ui' | 'playback' = 'air',
    instrumentOverride?: InstrumentId,
  ): void {
    if (!this.audioEngine.isUnlocked()) return;
    const targetInstrument = instrumentOverride ?? this.instrumentId;
    const safeVelocity = Math.min(1, Math.max(0.15, velocity));

    if (targetInstrument === 'air-drums') {
      this.triggerDrumPad(note, midi, safeVelocity, source);
      return;
    }

    const synth =
      targetInstrument === 'air-synth'
        ? this.ensureSynth()
        : targetInstrument === 'air-bass'
          ? this.ensureBass()
          : this.ensurePiano();

    if (this.heldNotes.has(note) || this.sustainedNotes.has(note)) {
      synth.triggerRelease(note, Tone.now());
      this.sustainedNotes.delete(note);
    }

    synth.triggerAttack(note, Tone.now(), safeVelocity);

    this.heldNotes.add(note);
    this.noteMidiMap.set(note, midi);

    this.events.emit('noteOn', {
      note,
      midi,
      velocity: safeVelocity,
      source,
      timestampMs: performance.now(),
    });
    this.emitActiveNotes();
  }

  private triggerDrumPad(
    padName: string,
    midi: number,
    velocity: number,
    source: 'air' | 'ui' | 'playback',
  ): void {
    const kit = this.ensureDrums();
    const now = Tone.now();

    switch (padName) {
      case 'KICK':
        kit.kick.triggerAttackRelease('C1', '8n', now, velocity);
        break;
      case 'SNARE':
        kit.snare.triggerAttackRelease('16n', now, velocity);
        break;
      case 'HH-CLOSED':
        // Choke open hi-hat cleanly on closed-hat hit
        kit.hihatOpenNoise.triggerRelease(now);
        kit.hihatOpenMetal.triggerRelease(now);
        kit.hihatClosedNoise.triggerAttackRelease('32n', now, velocity);
        kit.hihatClosedMetal.triggerAttackRelease(320, '32n', now, velocity);
        break;
      case 'HH-OPEN':
        kit.hihatOpenNoise.triggerAttackRelease('8n', now, velocity);
        kit.hihatOpenMetal.triggerAttackRelease(320, '8n', now, velocity);
        break;
      case 'CLAP':
        kit.clap.triggerAttackRelease('16n', now, velocity);
        break;
      case 'TOM':
        kit.tom.triggerAttackRelease('G2', '8n', now, velocity);
        break;
      default:
        kit.kick.triggerAttackRelease('C1', '8n', now, velocity);
        break;
    }

    // Visual flash for one-shot drum hit
    this.heldNotes.add(padName);
    this.noteMidiMap.set(padName, midi);
    const existing = this.drumFlashTimers.get(padName);
    if (existing !== undefined) window.clearTimeout(existing);
    const timer = window.setTimeout(() => {
      this.drumFlashTimers.delete(padName);
      this.heldNotes.delete(padName);
      this.emitActiveNotes();
    }, 140);
    this.drumFlashTimers.set(padName, timer);

    this.events.emit('noteOn', {
      note: padName,
      midi,
      velocity,
      source,
      timestampMs: performance.now(),
    });
    this.emitActiveNotes();
  }

  noteOff(note: string): void {
    if (this.instrumentId === 'air-drums') {
      return;
    }
    const midi = this.noteMidiMap.get(note) ?? 60;
    const wasHeld = this.heldNotes.delete(note);

    if (this.sustainActive && wasHeld) {
      this.sustainedNotes.add(note);
      this.events.emit('noteOff', { note, midi, timestampMs: performance.now() });
      this.emitActiveNotes();
      return;
    }

    this.sustainedNotes.delete(note);
    const now = Tone.now();
    this.pianoSynth?.triggerRelease(note, now);
    this.leadSynth?.triggerRelease(note, now);
    this.bassSynth?.triggerRelease(note, now);

    this.events.emit('noteOff', { note, midi, timestampMs: performance.now() });
    this.emitActiveNotes();
  }

  setSustain(active: boolean): void {
    if (this.sustainActive === active) return;
    this.sustainActive = active;

    if (!active && this.sustainedNotes.size > 0) {
      const toRelease = Array.from(this.sustainedNotes);
      this.sustainedNotes.clear();
      const now = Tone.now();
      this.pianoSynth?.triggerRelease(toRelease, now);
      this.leadSynth?.triggerRelease(toRelease, now);
      this.bassSynth?.triggerRelease(toRelease, now);
      this.emitActiveNotes();
    }
  }

  releaseAll(): void {
    const all = this.getActiveNotes();
    this.heldNotes.clear();
    this.sustainedNotes.clear();
    for (const timer of this.drumFlashTimers.values()) {
      window.clearTimeout(timer);
    }
    this.drumFlashTimers.clear();

    const now = Tone.now();
    this.pianoSynth?.releaseAll(now);
    this.leadSynth?.releaseAll(now);
    this.bassSynth?.releaseAll(now);

    for (const note of all) {
      this.events.emit('noteOff', {
        note,
        midi: this.noteMidiMap.get(note) ?? 60,
        timestampMs: performance.now(),
      });
    }
    this.emitActiveNotes();
  }

  dispose(): void {
    this.releaseAll();
    this.pianoSynth?.dispose();
    this.pianoFilter?.dispose();
    this.leadSynth?.dispose();
    this.synthFilter?.dispose();
    this.bassSynth?.dispose();
    if (this.drums) {
      this.drums.kick.dispose();
      this.drums.tom.dispose();
      this.drums.snare.dispose();
      this.drums.clap.dispose();
      this.drums.clapFilter.dispose();
      this.drums.hihatFilter.dispose();
      this.drums.hihatClosedNoise.dispose();
      this.drums.hihatOpenNoise.dispose();
      this.drums.hihatClosedMetal.dispose();
      this.drums.hihatOpenMetal.dispose();
    }
    this.pianoSynth = null;
    this.pianoFilter = null;
    this.leadSynth = null;
    this.synthFilter = null;
    this.bassSynth = null;
    this.drums = null;
    this.events.clear();
  }

  private emitActiveNotes(): void {
    this.events.emit('activeNotesChanged', this.getActiveNotes());
  }
}

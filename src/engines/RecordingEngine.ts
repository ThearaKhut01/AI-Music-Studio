import { StorageService } from '@/services/StorageService';
import { TypedEventBus } from './EventBus';
import { InstrumentEngine } from './InstrumentEngine';
import type { RecordedNoteEvent, RecordedTake } from './types';

export interface RecordingEngineEvents {
  recordingChange: boolean;
  playingTakeIdChange: string | null;
  takesChanged: RecordedTake[];
}

export class RecordingEngine {
  readonly events = new TypedEventBus<RecordingEngineEvents>();

  private readonly storage: StorageService;
  private readonly instrument: InstrumentEngine;

  private isRecording = false;
  private recordStartMs = 0;
  private buffer: RecordedNoteEvent[] = [];

  private playingTakeId: string | null = null;
  private playbackTimers: number[] = [];
  private takes: RecordedTake[] = [];

  constructor(storage: StorageService, instrument: InstrumentEngine) {
    this.storage = storage;
    this.instrument = instrument;
  }

  async loadTakes(): Promise<RecordedTake[]> {
    this.takes = await this.storage.listTakes();
    this.events.emit('takesChanged', [...this.takes]);
    return this.takes;
  }

  getTakes(): RecordedTake[] {
    return [...this.takes];
  }

  getIsRecording(): boolean {
    return this.isRecording;
  }

  getPlayingTakeId(): string | null {
    return this.playingTakeId;
  }

  startRecording(): void {
    this.stopPlayback();
    this.buffer = [];
    this.recordStartMs = performance.now();
    this.isRecording = true;
    this.events.emit('recordingChange', true);
  }

  captureNoteOn(note: string, midi: number, velocity: number): void {
    if (!this.isRecording) return;
    this.buffer.push({
      type: 'noteOn',
      note,
      midi,
      velocity,
      timeOffsetMs: Math.max(0, performance.now() - this.recordStartMs),
    });
  }

  captureNoteOff(note: string, midi: number): void {
    if (!this.isRecording) return;
    this.buffer.push({
      type: 'noteOff',
      note,
      midi,
      velocity: 0,
      timeOffsetMs: Math.max(0, performance.now() - this.recordStartMs),
    });
  }

  async stopRecording(): Promise<RecordedTake | null> {
    if (!this.isRecording) return null;
    this.isRecording = false;
    this.events.emit('recordingChange', false);

    if (this.buffer.length === 0) {
      return null;
    }

    const durationMs = Math.max(250, Math.round(performance.now() - this.recordStartMs));
    const instLabels: Record<string, string> = {
      'air-piano': 'Air Piano',
      'air-synth': 'Air Synth',
      'air-drums': 'Air Drums',
      'air-bass': 'Air Bass',
    };
    const instId = this.instrument.getInstrumentId();
    const take: RecordedTake = {
      id: `take-${Date.now()}`,
      name: `${instLabels[instId] ?? 'Studio'} Take ${this.takes.length + 1}`,
      createdAt: Date.now(),
      durationMs,
      instrument: instId,
      events: [...this.buffer],
    };

    this.buffer = [];
    await this.storage.saveTake(take);
    this.takes = [take, ...this.takes];
    this.events.emit('takesChanged', [...this.takes]);
    return take;
  }

  playTake(takeId: string): void {
    this.stopPlayback();
    const take = this.takes.find((t) => t.id === takeId);
    if (!take) return;

    this.playingTakeId = take.id;
    this.events.emit('playingTakeIdChange', take.id);

    for (const ev of take.events) {
      const timerId = window.setTimeout(() => {
        if (ev.type === 'noteOn') {
          this.instrument.noteOn(ev.note, ev.midi, ev.velocity, 'playback', take.instrument);
        } else {
          this.instrument.noteOff(ev.note);
        }
      }, ev.timeOffsetMs);
      this.playbackTimers.push(timerId);
    }

    const endTimer = window.setTimeout(() => {
      this.stopPlayback();
    }, take.durationMs + 450);
    this.playbackTimers.push(endTimer);
  }

  stopPlayback(): void {
    for (const id of this.playbackTimers) {
      window.clearTimeout(id);
    }
    this.playbackTimers = [];
    if (this.playingTakeId !== null) {
      this.playingTakeId = null;
      this.instrument.releaseAll();
      this.events.emit('playingTakeIdChange', null);
    }
  }

  exportTakeJson(takeId: string): void {
    const take = this.takes.find((t) => t.id === takeId);
    if (!take || typeof document === 'undefined') return;
    const blob = new Blob([JSON.stringify(take, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${take.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  async deleteTake(takeId: string): Promise<void> {
    if (this.playingTakeId === takeId) {
      this.stopPlayback();
    }
    await this.storage.deleteTake(takeId);
    this.takes = this.takes.filter((t) => t.id !== takeId);
    this.events.emit('takesChanged', [...this.takes]);
  }

  dispose(): void {
    this.stopPlayback();
    this.isRecording = false;
    this.events.clear();
  }
}

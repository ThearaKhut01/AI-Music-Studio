import { StorageService } from '@/services/StorageService';
import { encodeTakeToMidi } from '@/utils/midiExporter';
import { AudioEngine } from './AudioEngine';
import { TypedEventBus } from './EventBus';
import { InstrumentEngine } from './InstrumentEngine';
import type { RecordedNoteEvent, RecordedTake } from './types';

export interface RecordingEngineEvents {
  recordingChange: boolean;
  playingTakeIdsChange: string[];
  loopChange: boolean;
  takesChanged: RecordedTake[];
}

function pickSupportedAudioMime(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus'];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return '';
}

export class RecordingEngine {
  readonly events = new TypedEventBus<RecordingEngineEvents>();

  private readonly storage: StorageService;
  private readonly audio: AudioEngine;
  private readonly instrument: InstrumentEngine;

  private isRecording = false;
  private recordStartMs = 0;
  private buffer: RecordedNoteEvent[] = [];

  private mediaRecorder: MediaRecorder | null = null;
  private audioChunks: Blob[] = [];
  private activeAudioMime = '';

  private playingTakeTimers = new Map<string, number[]>();
  private loopEnabled = false;
  private takes: RecordedTake[] = [];

  constructor(storage: StorageService, audio: AudioEngine, instrument: InstrumentEngine) {
    this.storage = storage;
    this.audio = audio;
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

  getPlayingTakeIds(): string[] {
    return Array.from(this.playingTakeTimers.keys());
  }

  isTakePlaying(takeId: string): boolean {
    return this.playingTakeTimers.has(takeId);
  }

  isLoopEnabled(): boolean {
    return this.loopEnabled;
  }

  setLoopEnabled(enabled: boolean): void {
    this.loopEnabled = enabled;
    this.events.emit('loopChange', enabled);
  }

  startRecording(): void {
    // Allow recording over looping takes for live multi-track layering; stop non-looping playback
    if (this.playingTakeTimers.size > 0 && !this.loopEnabled) {
      this.stopPlayback();
    }
    this.buffer = [];
    this.audioChunks = [];
    this.recordStartMs = performance.now();
    this.isRecording = true;

    const stream = this.audio.getRecordableStream();
    if (stream && typeof MediaRecorder !== 'undefined') {
      try {
        this.activeAudioMime = pickSupportedAudioMime();
        this.mediaRecorder = this.activeAudioMime
          ? new MediaRecorder(stream, { mimeType: this.activeAudioMime })
          : new MediaRecorder(stream);
        this.mediaRecorder.ondataavailable = (ev) => {
          if (ev.data.size > 0) this.audioChunks.push(ev.data);
        };
        this.mediaRecorder.start(250);
      } catch {
        this.mediaRecorder = null;
      }
    }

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

    const audioBlob = await this.finalizeAudioRecorder();

    if (this.buffer.length === 0 && !audioBlob) {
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
      ...(audioBlob ? { audioBlob, audioMimeType: this.activeAudioMime || audioBlob.type } : {}),
    };

    this.buffer = [];
    await this.storage.saveTake(take);
    this.takes = [take, ...this.takes];
    this.events.emit('takesChanged', [...this.takes]);
    return take;
  }

  private finalizeAudioRecorder(): Promise<Blob | null> {
    const rec = this.mediaRecorder;
    this.mediaRecorder = null;
    if (!rec || rec.state === 'inactive') {
      return Promise.resolve(null);
    }

    return new Promise((resolve) => {
      rec.onstop = () => {
        const chunks = this.audioChunks;
        this.audioChunks = [];
        if (chunks.length === 0) {
          resolve(null);
          return;
        }
        resolve(new Blob(chunks, { type: this.activeAudioMime || 'audio/webm' }));
      };
      try {
        rec.stop();
      } catch {
        resolve(null);
      }
    });
  }

  playTake(takeId: string): void {
    const take = this.takes.find((t) => t.id === takeId);
    if (!take) return;
    if (this.playingTakeTimers.has(takeId)) {
      this.stopTake(takeId);
    }

    this.playingTakeTimers.set(take.id, []);
    this.events.emit('playingTakeIdsChange', this.getPlayingTakeIds());
    this.scheduleTakePass(take);
  }

  private scheduleTakePass(take: RecordedTake): void {
    if (!this.playingTakeTimers.has(take.id)) return;
    const timers: number[] = [];
    this.playingTakeTimers.set(take.id, timers);

    for (const ev of take.events) {
      const timerId = window.setTimeout(() => {
        if (!this.playingTakeTimers.has(take.id)) return;
        if (ev.type === 'noteOn') {
          this.instrument.noteOn(ev.note, ev.midi, ev.velocity, 'playback', take.instrument);
        } else {
          this.instrument.noteOff(ev.note);
        }
      }, ev.timeOffsetMs);
      timers.push(timerId);
    }

    const endTimer = window.setTimeout(() => {
      if (!this.playingTakeTimers.has(take.id)) return;
      if (this.loopEnabled) {
        this.scheduleTakePass(take);
      } else {
        this.stopTake(take.id);
      }
    }, take.durationMs + 250);
    timers.push(endTimer);
  }

  stopTake(takeId: string): void {
    const timers = this.playingTakeTimers.get(takeId);
    if (!timers) return;
    for (const id of timers) {
      window.clearTimeout(id);
    }
    this.playingTakeTimers.delete(takeId);
    if (this.playingTakeTimers.size === 0) {
      this.instrument.releaseAll();
    }
    this.events.emit('playingTakeIdsChange', this.getPlayingTakeIds());
  }

  stopPlayback(): void {
    if (this.playingTakeTimers.size === 0) return;
    for (const timers of this.playingTakeTimers.values()) {
      for (const id of timers) {
        window.clearTimeout(id);
      }
    }
    this.playingTakeTimers.clear();
    this.instrument.releaseAll();
    this.events.emit('playingTakeIdsChange', []);
  }

  exportTakeJson(takeId: string): void {
    const take = this.takes.find((t) => t.id === takeId);
    if (!take || typeof document === 'undefined') return;
    const { audioBlob: _ignored, ...serializable } = take;
    const blob = new Blob([JSON.stringify(serializable, null, 2)], { type: 'application/json' });
    this.triggerDownload(blob, `${take.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`);
  }

  exportTakeMidi(takeId: string, bpm: number): void {
    const take = this.takes.find((t) => t.id === takeId);
    if (!take || typeof document === 'undefined') return;
    const bytes = encodeTakeToMidi(take, bpm);
    const buffer = bytes.buffer.slice(
      bytes.byteOffset,
      bytes.byteOffset + bytes.byteLength,
    ) as ArrayBuffer;
    const blob = new Blob([buffer], { type: 'audio/midi' });
    this.triggerDownload(blob, `${take.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.mid`);
  }

  exportTakeAudio(takeId: string): void {
    const take = this.takes.find((t) => t.id === takeId);
    if (!take?.audioBlob || typeof document === 'undefined') return;
    const ext = take.audioMimeType?.includes('ogg') ? 'ogg' : 'webm';
    this.triggerDownload(
      take.audioBlob,
      `${take.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.${ext}`,
    );
  }

  private triggerDownload(blob: Blob, filename: string): void {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  async deleteTake(takeId: string): Promise<void> {
    if (this.playingTakeTimers.has(takeId)) {
      this.stopTake(takeId);
    }
    await this.storage.deleteTake(takeId);
    this.takes = this.takes.filter((t) => t.id !== takeId);
    this.events.emit('takesChanged', [...this.takes]);
  }

  dispose(): void {
    this.stopPlayback();
    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      try {
        this.mediaRecorder.stop();
      } catch {
        // ignore
      }
    }
    this.mediaRecorder = null;
    this.isRecording = false;
    this.events.clear();
  }
}

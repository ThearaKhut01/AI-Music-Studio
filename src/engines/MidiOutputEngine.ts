import { TypedEventBus } from './EventBus';
import type { InstrumentId } from './types';

export interface MidiOutputOption {
  id: string;
  name: string;
  manufacturer: string;
}

export type MidiOutputStatus = 'idle' | 'unsupported' | 'denied' | 'ready';

export interface MidiOutputEvents {
  status: MidiOutputStatus;
  outputsChanged: MidiOutputOption[];
  selectedOutputChanged: string | null;
}

export function buildMidiNoteOnMessage(channel: number, midi: number, velocity: number): [number, number, number] {
  const ch = Math.min(15, Math.max(0, Math.floor(channel)));
  const note = Math.min(127, Math.max(0, Math.round(midi)));
  const vel = Math.min(127, Math.max(1, Math.round(velocity * 127)));
  return [0x90 | ch, note, vel];
}

export function buildMidiNoteOffMessage(channel: number, midi: number): [number, number, number] {
  const ch = Math.min(15, Math.max(0, Math.floor(channel)));
  const note = Math.min(127, Math.max(0, Math.round(midi)));
  return [0x80 | ch, note, 0];
}

export function buildMidiSustainMessage(channel: number, active: boolean): [number, number, number] {
  const ch = Math.min(15, Math.max(0, Math.floor(channel)));
  return [0xb0 | ch, 64, active ? 127 : 0];
}

export class MidiOutputEngine {
  readonly events = new TypedEventBus<MidiOutputEvents>();

  private access: MIDIAccess | null = null;
  private status: MidiOutputStatus = 'idle';
  private outputs: MidiOutputOption[] = [];
  private selectedOutputId: string | null = null;

  getStatus(): MidiOutputStatus {
    return this.status;
  }

  getOutputs(): MidiOutputOption[] {
    return [...this.outputs];
  }

  getSelectedOutputId(): string | null {
    return this.selectedOutputId;
  }

  async initialize(): Promise<boolean> {
    if (typeof navigator === 'undefined' || typeof navigator.requestMIDIAccess !== 'function') {
      this.setStatus('unsupported');
      return false;
    }
    if (this.access) {
      this.refreshOutputs();
      return true;
    }

    try {
      this.access = await navigator.requestMIDIAccess({ sysex: false });
      this.access.onstatechange = () => {
        this.refreshOutputs();
      };
      this.setStatus('ready');
      this.refreshOutputs();
      return true;
    } catch {
      this.setStatus('denied');
      return false;
    }
  }

  selectOutput(outputId: string | null): void {
    this.selectedOutputId = outputId || null;
    this.events.emit('selectedOutputChanged', this.selectedOutputId);
  }

  sendNoteOn(midi: number, velocity: number, instrument: InstrumentId): void {
    const port = this.getActivePort();
    if (!port) return;
    const channel = instrument === 'air-drums' ? 9 : 0;
    try {
      port.send(buildMidiNoteOnMessage(channel, midi, velocity));
    } catch {
      // Ignore transient disconnected port errors
    }
  }

  sendNoteOff(midi: number, instrument: InstrumentId): void {
    const port = this.getActivePort();
    if (!port) return;
    const channel = instrument === 'air-drums' ? 9 : 0;
    try {
      port.send(buildMidiNoteOffMessage(channel, midi));
    } catch {
      // Ignore
    }
  }

  sendSustain(active: boolean): void {
    const port = this.getActivePort();
    if (!port) return;
    try {
      port.send(buildMidiSustainMessage(0, active));
    } catch {
      // Ignore
    }
  }

  sendAllNotesOff(): void {
    const port = this.getActivePort();
    if (!port) return;
    try {
      // CC 123 (All Notes Off) + CC 64 (Sustain Off) on channel 1 & 10
      port.send([0xb0, 123, 0]);
      port.send([0xb0, 64, 0]);
      port.send([0xb9, 123, 0]);
    } catch {
      // Ignore
    }
  }

  dispose(): void {
    this.sendAllNotesOff();
    if (this.access) {
      this.access.onstatechange = null;
      this.access = null;
    }
    this.outputs = [];
    this.selectedOutputId = null;
    this.events.clear();
  }

  private getActivePort(): MIDIOutput | null {
    if (!this.access || !this.selectedOutputId) return null;
    return this.access.outputs.get(this.selectedOutputId) ?? null;
  }

  private refreshOutputs(): void {
    if (!this.access) return;
    const list: MidiOutputOption[] = [];
    this.access.outputs.forEach((port) => {
      list.push({
        id: port.id,
        name: port.name || `MIDI Out (${port.id})`,
        manufacturer: port.manufacturer || '',
      });
    });
    this.outputs = list;

    if (this.selectedOutputId && !list.some((o) => o.id === this.selectedOutputId)) {
      this.selectedOutputId = null;
      this.events.emit('selectedOutputChanged', null);
    }

    this.events.emit('outputsChanged', [...list]);
  }

  private setStatus(next: MidiOutputStatus): void {
    this.status = next;
    this.events.emit('status', next);
  }
}

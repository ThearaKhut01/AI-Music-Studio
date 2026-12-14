import { TypedEventBus } from './EventBus';
import type {
  CalibrationBox,
  CalibrationStep,
  InstrumentId,
  KeyLayoutId,
  PianoKeyDef,
  SpatialMappingState,
  Vec2,
} from './types';

export interface SpatialMappingEvents {
  calibrationChange: CalibrationBox;
  calibrationStepChange: CalibrationStep;
  layoutChange: PianoKeyDef[];
}

export const DEFAULT_CALIBRATION_BOX: CalibrationBox = {
  left: 0.12,
  right: 0.88,
  top: 0.24,
  bottom: 0.78,
  updatedAt: 0,
};

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;

export function midiToNoteName(midi: number): { noteName: string; label: string; octave: number } {
  const clamped = Math.max(21, Math.min(108, Math.round(midi)));
  const pc = clamped % 12;
  const octave = Math.floor(clamped / 12) - 1;
  const label = NOTE_NAMES[pc];
  return { noteName: `${label}${octave}`, label, octave };
}

const LAYOUT_MIDI_NOTES: Record<KeyLayoutId, number[]> = {
  // C4..B5 (14 natural keys)
  'c-major-2oct': [60, 62, 64, 65, 67, 69, 71, 72, 74, 76, 77, 79, 81, 83],
  // C4..C5 (8 natural keys)
  'c-major-1oct': [60, 62, 64, 65, 67, 69, 71, 72],
  // C4..A5 Pentatonic (10 keys)
  'c-pentatonic-2oct': [60, 62, 64, 67, 69, 72, 74, 76, 79, 81],
};

export const DRUM_PAD_DEFS: PianoKeyDef[] = [
  {
    index: 0,
    noteName: 'HH-CLOSED',
    label: 'HI-HAT',
    sublabel: 'CLOSED',
    octave: 0,
    midi: 42,
    leftNorm: 0,
    rightNorm: 1 / 3,
    topNorm: 0,
    bottomNorm: 0.5,
  },
  {
    index: 1,
    noteName: 'HH-OPEN',
    label: 'OPEN HAT',
    sublabel: 'OH',
    octave: 0,
    midi: 46,
    leftNorm: 1 / 3,
    rightNorm: 2 / 3,
    topNorm: 0,
    bottomNorm: 0.5,
  },
  {
    index: 2,
    noteName: 'CLAP',
    label: 'CLAP',
    sublabel: 'CP',
    octave: 0,
    midi: 39,
    leftNorm: 2 / 3,
    rightNorm: 1,
    topNorm: 0,
    bottomNorm: 0.5,
  },
  {
    index: 3,
    noteName: 'KICK',
    label: 'KICK',
    sublabel: 'BD',
    octave: 0,
    midi: 36,
    leftNorm: 0,
    rightNorm: 1 / 3,
    topNorm: 0.5,
    bottomNorm: 1,
  },
  {
    index: 4,
    noteName: 'SNARE',
    label: 'SNARE',
    sublabel: 'SD',
    octave: 0,
    midi: 38,
    leftNorm: 1 / 3,
    rightNorm: 2 / 3,
    topNorm: 0.5,
    bottomNorm: 1,
  },
  {
    index: 5,
    noteName: 'TOM',
    label: 'TOM',
    sublabel: 'LT',
    octave: 0,
    midi: 45,
    leftNorm: 2 / 3,
    rightNorm: 1,
    topNorm: 0.5,
    bottomNorm: 1,
  },
];

export function buildPianoKeys(
  layoutId: KeyLayoutId,
  octaveOffset: -1 | 0 | 1 = 0,
  instrument: InstrumentId = 'air-piano',
): PianoKeyDef[] {
  if (instrument === 'air-drums') {
    return DRUM_PAD_DEFS;
  }

  const baseMidis = LAYOUT_MIDI_NOTES[layoutId];
  const instrumentOctaveShift = instrument === 'air-bass' ? -2 : 0;
  const count = baseMidis.length;
  return baseMidis.map((baseMidi, index) => {
    const midi = baseMidi + (octaveOffset + instrumentOctaveShift) * 12;
    const { noteName, label, octave } = midiToNoteName(midi);
    return {
      index,
      noteName,
      label,
      sublabel: String(octave),
      octave,
      midi,
      leftNorm: index / count,
      rightNorm: (index + 1) / count,
      topNorm: 0,
      bottomNorm: 1,
    };
  });
}

function clamp01(v: number): number {
  return Math.min(1, Math.max(0, v));
}

export class SpatialMappingEngine {
  readonly events = new TypedEventBus<SpatialMappingEvents>();

  private box: CalibrationBox = { ...DEFAULT_CALIBRATION_BOX };
  private instrument: InstrumentId = 'air-piano';
  private layoutId: KeyLayoutId = 'c-major-2oct';
  private octaveOffset: -1 | 0 | 1 = 0;
  private keys: PianoKeyDef[] = buildPianoKeys(this.layoutId, this.octaveOffset, this.instrument);

  private calibrationStep: CalibrationStep = 'idle';
  private pendingTopLeft: Vec2 | null = null;
  private lastKeyIndexBySlot: Record<'right' | 'left', number | null> = {
    right: null,
    left: null,
  };
  /** Fraction of a key width used as boundary hysteresis to prevent edge jitter. */
  private readonly boundaryHysteresis = 0.08;

  getCalibrationBox(): CalibrationBox {
    return this.box;
  }

  setCalibrationBox(box: CalibrationBox): void {
    const normalized = this.normalizeBox(box);
    this.box = normalized;
    this.events.emit('calibrationChange', this.box);
  }

  resetCalibration(): CalibrationBox {
    this.calibrationStep = 'idle';
    this.pendingTopLeft = null;
    this.box = { ...DEFAULT_CALIBRATION_BOX, updatedAt: Date.now() };
    this.events.emit('calibrationStepChange', 'idle');
    this.events.emit('calibrationChange', this.box);
    return this.box;
  }

  getCalibrationStep(): CalibrationStep {
    return this.calibrationStep;
  }

  getPendingTopLeft(): Vec2 | null {
    return this.pendingTopLeft;
  }

  startCalibration(): void {
    this.pendingTopLeft = null;
    this.calibrationStep = 'top-left';
    this.events.emit('calibrationStepChange', this.calibrationStep);
  }

  cancelCalibration(): void {
    this.pendingTopLeft = null;
    this.calibrationStep = 'idle';
    this.events.emit('calibrationStepChange', this.calibrationStep);
  }

  captureCalibrationPoint(point: Vec2): CalibrationBox | null {
    const clamped: Vec2 = { x: clamp01(point.x), y: clamp01(point.y) };

    if (this.calibrationStep === 'top-left') {
      this.pendingTopLeft = clamped;
      this.calibrationStep = 'bottom-right';
      this.events.emit('calibrationStepChange', this.calibrationStep);
      return null;
    }

    if (this.calibrationStep === 'bottom-right' && this.pendingTopLeft) {
      const box = this.normalizeBox({
        left: Math.min(this.pendingTopLeft.x, clamped.x),
        right: Math.max(this.pendingTopLeft.x, clamped.x),
        top: Math.min(this.pendingTopLeft.y, clamped.y),
        bottom: Math.max(this.pendingTopLeft.y, clamped.y),
        updatedAt: Date.now(),
      });
      this.box = box;
      this.pendingTopLeft = null;
      this.calibrationStep = 'idle';
      this.events.emit('calibrationStepChange', 'idle');
      this.events.emit('calibrationChange', box);
      return box;
    }

    return null;
  }

  setInstrument(instrument: InstrumentId): void {
    if (this.instrument === instrument) return;
    this.instrument = instrument;
    this.lastKeyIndexBySlot = { right: null, left: null };
    this.keys = buildPianoKeys(this.layoutId, this.octaveOffset, this.instrument);
    this.events.emit('layoutChange', this.keys);
  }

  getInstrument(): InstrumentId {
    return this.instrument;
  }

  getLayoutId(): KeyLayoutId {
    return this.layoutId;
  }

  setLayout(layoutId: KeyLayoutId): void {
    this.layoutId = layoutId;
    this.lastKeyIndexBySlot = { right: null, left: null };
    this.keys = buildPianoKeys(this.layoutId, this.octaveOffset, this.instrument);
    this.events.emit('layoutChange', this.keys);
  }

  getOctaveOffset(): -1 | 0 | 1 {
    return this.octaveOffset;
  }

  setOctaveOffset(offset: -1 | 0 | 1): void {
    if (this.octaveOffset === offset) return;
    this.octaveOffset = offset;
    this.keys = buildPianoKeys(this.layoutId, this.octaveOffset, this.instrument);
    this.events.emit('layoutChange', this.keys);
  }

  getKeys(): PianoKeyDef[] {
    return this.keys;
  }

  mapPoint(point: Vec2 | null, slot: 'right' | 'left' = 'right'): SpatialMappingState {
    if (!point) {
      this.lastKeyIndexBySlot[slot] = null;
      return {
        insideZone: false,
        hoveredKeyIndex: null,
        hoveredKey: null,
        normalizedInZone: null,
      };
    }

    const width = Math.max(this.box.right - this.box.left, 0.05);
    const height = Math.max(this.box.bottom - this.box.top, 0.05);

    const nx = (point.x - this.box.left) / width;
    const ny = (point.y - this.box.top) / height;

    const insideZone = nx >= 0 && nx <= 1 && ny >= 0 && ny <= 1;
    if (!insideZone) {
      this.lastKeyIndexBySlot[slot] = null;
      return {
        insideZone: false,
        hoveredKeyIndex: null,
        hoveredKey: null,
        normalizedInZone: { x: nx, y: ny },
      };
    }

    if (this.instrument === 'air-drums') {
      // 3 columns x 2 rows 2D pad grid
      const col = Math.min(2, Math.max(0, Math.floor(nx * 3)));
      const row = ny < 0.5 ? 0 : 1;
      const candidateIndex = row * 3 + col;
      this.lastKeyIndexBySlot[slot] = candidateIndex;
      return {
        insideZone: true,
        hoveredKeyIndex: candidateIndex,
        hoveredKey: this.keys[candidateIndex] ?? null,
        normalizedInZone: { x: nx, y: ny },
      };
    }

    const keyCount = this.keys.length;
    const rawFloatIndex = nx * keyCount;
    let candidateIndex = Math.min(keyCount - 1, Math.max(0, Math.floor(rawFloatIndex)));

    const prevIndex = this.lastKeyIndexBySlot[slot];
    if (prevIndex !== null && prevIndex !== candidateIndex) {
      const prevLeft = prevIndex;
      const prevRight = prevIndex + 1;
      if (
        rawFloatIndex >= prevLeft - this.boundaryHysteresis &&
        rawFloatIndex <= prevRight + this.boundaryHysteresis
      ) {
        candidateIndex = prevIndex;
      }
    }

    this.lastKeyIndexBySlot[slot] = candidateIndex;
    return {
      insideZone: true,
      hoveredKeyIndex: candidateIndex,
      hoveredKey: this.keys[candidateIndex] ?? null,
      normalizedInZone: { x: nx, y: ny },
    };
  }

  private normalizeBox(box: CalibrationBox): CalibrationBox {
    let left = clamp01(Math.min(box.left, box.right));
    let right = clamp01(Math.max(box.left, box.right));
    let top = clamp01(Math.min(box.top, box.bottom));
    let bottom = clamp01(Math.max(box.top, box.bottom));

    const minW = 0.2;
    const minH = 0.15;
    if (right - left < minW) {
      const cx = (left + right) / 2;
      left = clamp01(cx - minW / 2);
      right = clamp01(left + minW);
      if (right - left < minW) left = clamp01(right - minW);
    }
    if (bottom - top < minH) {
      const cy = (top + bottom) / 2;
      top = clamp01(cy - minH / 2);
      bottom = clamp01(top + minH);
      if (bottom - top < minH) top = clamp01(bottom - minH);
    }

    return { left, right, top, bottom, updatedAt: box.updatedAt || Date.now() };
  }
}

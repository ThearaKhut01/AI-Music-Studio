import { TypedEventBus } from './EventBus';
import type {
  GestureFrame,
  HandTrackingFrame,
  Landmark3D,
  LeftHandControlMode,
  LeftHandGestureState,
  PinchEvent,
  PinchSensitivityPreset,
  RightHandGestureState,
  TrackedHand,
  Vec2,
} from './types';

export interface GestureEngineConfig {
  /** Scale-normalized thumb-index ratio below which pinch activates. */
  pinchStartRatio: number;
  /** Scale-normalized thumb-index ratio above which pinch releases (hysteresis). */
  pinchReleaseRatio: number;
  /** Minimum ms pinch must remain below threshold to trigger (anti-jitter). */
  debounceMs: number;
  /** Minimum ms after release before another pinch can start. */
  retriggerCooldownMs: number;
  /** EMA smoothing factor for fingertip position (0..1, higher = less smoothing). */
  positionAlpha: number;
}

export const DEFAULT_GESTURE_CONFIG: GestureEngineConfig = {
  pinchStartRatio: 0.30,
  pinchReleaseRatio: 0.44,
  debounceMs: 28,
  retriggerCooldownMs: 45,
  positionAlpha: 0.45,
};

export const PINCH_PRESETS: Record<
  PinchSensitivityPreset,
  Pick<GestureEngineConfig, 'pinchStartRatio' | 'pinchReleaseRatio' | 'debounceMs'>
> = {
  tight: { pinchStartRatio: 0.24, pinchReleaseRatio: 0.38, debounceMs: 36 },
  balanced: { pinchStartRatio: 0.30, pinchReleaseRatio: 0.44, debounceMs: 28 },
  easy: { pinchStartRatio: 0.36, pinchReleaseRatio: 0.50, debounceMs: 20 },
};

export interface GestureEngineEvents {
  gestureFrame: GestureFrame;
  pinchStart: PinchEvent;
  pinchEnd: PinchEvent;
  sustainChange: boolean;
  octaveChange: -1 | 0 | 1;
  expressionVolumeChange: number;
}

const WRIST = 0;
const THUMB_TIP = 4;
const INDEX_MCP = 5;
const INDEX_TIP = 8;
const MIDDLE_MCP = 9;
const PINKY_MCP = 17;

export function dist2D(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/**
 * Computes a hand-size-invariant scale reference in normalized image coordinates.
 * Uses the larger of wrist-to-middle-MCP and palm width (index-MCP to pinky-MCP)
 * so hand rotation or different hand sizes / camera distances remain consistent.
 */
export function computeHandScale(landmarks: Landmark3D[]): number {
  if (landmarks.length < 21) return 0;
  const wristToMiddle = dist2D(landmarks[WRIST], landmarks[MIDDLE_MCP]);
  const palmWidth = dist2D(landmarks[INDEX_MCP], landmarks[PINKY_MCP]);
  return Math.max(wristToMiddle, palmWidth, 1e-4);
}

export function computePinchRatio(landmarks: Landmark3D[]): {
  ratio: number;
  handScale: number;
} {
  if (landmarks.length < 21) {
    return { ratio: 1, handScale: 0 };
  }
  const handScale = computeHandScale(landmarks);
  const thumbIndexDist = dist2D(landmarks[THUMB_TIP], landmarks[INDEX_TIP]);
  return {
    ratio: thumbIndexDist / handScale,
    handScale,
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

interface HandPinchTracker {
  isPinching: boolean;
  belowThresholdSince: number | null;
  lastReleaseAt: number;
  lastRatio: number;
  lastTimestampMs: number;
  smoothedIndex: Vec2 | null;
}

export class GestureEngine {
  readonly events = new TypedEventBus<GestureEngineEvents>();

  private config: GestureEngineConfig;
  private sensitivityPreset: PinchSensitivityPreset = 'balanced';
  private leftControlMode: LeftHandControlMode = 'sustain';

  private rightTracker: HandPinchTracker = this.createTracker();
  private leftTracker: HandPinchTracker = this.createTracker();

  private lastSustain = false;
  private lastOctave: -1 | 0 | 1 = 0;
  private lastExpressionVolume = 0.85;

  constructor(config: Partial<GestureEngineConfig> = {}) {
    this.config = { ...DEFAULT_GESTURE_CONFIG, ...config };
  }

  private createTracker(): HandPinchTracker {
    return {
      isPinching: false,
      belowThresholdSince: null,
      lastReleaseAt: -Infinity,
      lastRatio: 1,
      lastTimestampMs: 0,
      smoothedIndex: null,
    };
  }

  getSensitivityPreset(): PinchSensitivityPreset {
    return this.sensitivityPreset;
  }

  setSensitivityPreset(preset: PinchSensitivityPreset): void {
    this.sensitivityPreset = preset;
    this.config = { ...this.config, ...PINCH_PRESETS[preset] };
  }

  setLeftControlMode(mode: LeftHandControlMode): void {
    this.leftControlMode = mode;
    if (mode !== 'sustain' && this.lastSustain) {
      this.lastSustain = false;
      this.events.emit('sustainChange', false);
    }
    if (mode !== 'octave' && this.lastOctave !== 0) {
      this.lastOctave = 0;
      this.events.emit('octaveChange', 0);
    }
    if (mode !== 'volume' && this.lastExpressionVolume !== 1) {
      this.lastExpressionVolume = 1;
      this.events.emit('expressionVolumeChange', 1);
    }
  }

  getLeftControlMode(): LeftHandControlMode {
    return this.leftControlMode;
  }

  reset(timestampMs = performance.now()): void {
    if (this.rightTracker.isPinching) {
      const pos = this.rightTracker.smoothedIndex ?? { x: 0.5, y: 0.5 };
      this.rightTracker.isPinching = false;
      this.events.emit('pinchEnd', {
        side: 'Right',
        position: pos,
        velocity: 0,
        timestampMs,
      });
    }
    if (this.leftTracker.isPinching) {
      const pos = this.leftTracker.smoothedIndex ?? { x: 0.5, y: 0.5 };
      this.leftTracker.isPinching = false;
      this.events.emit('pinchEnd', {
        side: 'Left',
        position: pos,
        velocity: 0,
        timestampMs,
      });
    }
    if (this.lastSustain) {
      this.lastSustain = false;
      this.events.emit('sustainChange', false);
    }
    this.rightTracker = this.createTracker();
    this.leftTracker = this.createTracker();
  }

  processFrame(frame: HandTrackingFrame): GestureFrame {
    const rightHand = this.pickBestHand(frame.hands, 'Right');
    const leftHand = this.pickBestHand(frame.hands, 'Left');

    const rightState = this.processRightHand(rightHand, frame.timestampMs);
    const leftState = this.processLeftHand(leftHand, frame.timestampMs);

    const gestureFrame: GestureFrame = {
      timestampMs: frame.timestampMs,
      right: rightState,
      left: leftState,
    };

    this.events.emit('gestureFrame', gestureFrame);
    return gestureFrame;
  }

  private pickBestHand(hands: TrackedHand[], side: 'Right' | 'Left'): TrackedHand | null {
    let best: TrackedHand | null = null;
    for (const h of hands) {
      if (h.side === side && (!best || h.confidence > best.confidence)) {
        best = h;
      }
    }
    return best;
  }

  private smoothPosition(tracker: HandPinchTracker, raw: Vec2): Vec2 {
    if (!tracker.smoothedIndex) {
      tracker.smoothedIndex = { x: raw.x, y: raw.y };
      return tracker.smoothedIndex;
    }
    const a = this.config.positionAlpha;
    tracker.smoothedIndex = {
      x: tracker.smoothedIndex.x + a * (raw.x - tracker.smoothedIndex.x),
      y: tracker.smoothedIndex.y + a * (raw.y - tracker.smoothedIndex.y),
    };
    return tracker.smoothedIndex;
  }

  private updatePinchState(
    tracker: HandPinchTracker,
    side: 'Right' | 'Left',
    ratio: number,
    position: Vec2,
    timestampMs: number,
  ): { isPinching: boolean; velocity: number } {
    const dtSec = Math.max((timestampMs - tracker.lastTimestampMs) / 1000, 0.004);
    const closingSpeed = (tracker.lastRatio - ratio) / dtSec;
    const velocity = clamp(0.45 + closingSpeed * 0.14, 0.35, 1.0);

    if (!tracker.isPinching) {
      const cooldownElapsed = timestampMs - tracker.lastReleaseAt >= this.config.retriggerCooldownMs;
      if (ratio <= this.config.pinchStartRatio && cooldownElapsed) {
        if (tracker.belowThresholdSince === null) {
          tracker.belowThresholdSince = timestampMs;
        }
        if (timestampMs - tracker.belowThresholdSince >= this.config.debounceMs) {
          tracker.isPinching = true;
          tracker.belowThresholdSince = null;
          this.events.emit('pinchStart', {
            side,
            position: { ...position },
            velocity,
            timestampMs,
          });
        }
      } else {
        tracker.belowThresholdSince = null;
      }
    } else if (ratio >= this.config.pinchReleaseRatio) {
      tracker.isPinching = false;
      tracker.lastReleaseAt = timestampMs;
      tracker.belowThresholdSince = null;
      this.events.emit('pinchEnd', {
        side,
        position: { ...position },
        velocity: 0,
        timestampMs,
      });
    }

    tracker.lastRatio = ratio;
    tracker.lastTimestampMs = timestampMs;

    return { isPinching: tracker.isPinching, velocity };
  }

  private processRightHand(hand: TrackedHand | null, timestampMs: number): RightHandGestureState {
    if (!hand || hand.landmarks.length < 21) {
      if (this.rightTracker.isPinching) {
        const lastPos = this.rightTracker.smoothedIndex ?? { x: 0.5, y: 0.5 };
        this.rightTracker.isPinching = false;
        this.rightTracker.lastReleaseAt = timestampMs;
        this.events.emit('pinchEnd', {
          side: 'Right',
          position: lastPos,
          velocity: 0,
          timestampMs,
        });
      }
      this.rightTracker.belowThresholdSince = null;
      this.rightTracker.smoothedIndex = null;
      return {
        detected: false,
        indexTip: null,
        thumbTip: null,
        pinchRatio: 1,
        isPinching: false,
        velocity: 0,
        handScale: 0,
      };
    }

    const { ratio, handScale } = computePinchRatio(hand.landmarks);
    const indexTip = this.smoothPosition(this.rightTracker, hand.landmarks[INDEX_TIP]);
    const thumbTip: Vec2 = { x: hand.landmarks[THUMB_TIP].x, y: hand.landmarks[THUMB_TIP].y };

    const { isPinching, velocity } = this.updatePinchState(
      this.rightTracker,
      'Right',
      ratio,
      indexTip,
      timestampMs,
    );

    return {
      detected: true,
      indexTip,
      thumbTip,
      pinchRatio: ratio,
      isPinching,
      velocity,
      handScale,
    };
  }

  private processLeftHand(hand: TrackedHand | null, timestampMs: number): LeftHandGestureState {
    if (!hand || hand.landmarks.length < 21) {
      if (this.leftTracker.isPinching) {
        const lastPos = this.leftTracker.smoothedIndex ?? { x: 0.5, y: 0.5 };
        this.leftTracker.isPinching = false;
        this.leftTracker.lastReleaseAt = timestampMs;
        this.events.emit('pinchEnd', {
          side: 'Left',
          position: lastPos,
          velocity: 0,
          timestampMs,
        });
      }
      if (this.lastSustain) {
        this.lastSustain = false;
        this.events.emit('sustainChange', false);
      }
      this.leftTracker.belowThresholdSince = null;
      this.leftTracker.smoothedIndex = null;

      return {
        detected: false,
        indexTip: null,
        pinchRatio: 1,
        isPinching: false,
        heightNormalized: 0.5,
        sustainActive: this.lastSustain,
        octaveOffset: this.lastOctave,
        expressionVolume: this.lastExpressionVolume,
      };
    }

    const { ratio } = computePinchRatio(hand.landmarks);
    const indexTip = this.smoothPosition(this.leftTracker, hand.landmarks[INDEX_TIP]);
    const { isPinching } = this.updatePinchState(
      this.leftTracker,
      'Left',
      ratio,
      indexTip,
      timestampMs,
    );

    // Height: 1.0 near top of frame (y=0.15), 0.0 near bottom (y=0.85)
    const heightNormalized = clamp((0.85 - indexTip.y) / 0.7, 0, 1);

    if (this.leftControlMode === 'sustain') {
      if (isPinching !== this.lastSustain) {
        this.lastSustain = isPinching;
        this.events.emit('sustainChange', isPinching);
      }
    } else if (this.leftControlMode === 'octave') {
      let nextOctave: -1 | 0 | 1 = 0;
      if (heightNormalized > 0.68) nextOctave = 1;
      else if (heightNormalized < 0.32) nextOctave = -1;
      if (nextOctave !== this.lastOctave) {
        this.lastOctave = nextOctave;
        this.events.emit('octaveChange', nextOctave);
      }
    } else if (this.leftControlMode === 'volume') {
      const nextVol = clamp(0.15 + heightNormalized * 0.85, 0.15, 1);
      if (Math.abs(nextVol - this.lastExpressionVolume) > 0.02) {
        this.lastExpressionVolume = nextVol;
        this.events.emit('expressionVolumeChange', nextVol);
      }
    }

    return {
      detected: true,
      indexTip,
      pinchRatio: ratio,
      isPinching,
      heightNormalized,
      sustainActive: this.lastSustain,
      octaveOffset: this.lastOctave,
      expressionVolume: this.lastExpressionVolume,
    };
  }
}

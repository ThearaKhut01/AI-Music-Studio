export interface Vec2 {
  x: number;
  y: number;
}

export interface Landmark3D {
  x: number;
  y: number;
  z: number;
}

export type HandSide = 'Right' | 'Left';

export interface TrackedHand {
  side: HandSide;
  confidence: number;
  /** Normalized landmarks in visual canvas space (0..1, already mirrored if preview is mirrored). */
  landmarks: Landmark3D[];
  worldLandmarks: Landmark3D[];
}

export type TrackingDelegate = 'GPU' | 'CPU';
export type TrackingDelegatePreference = 'auto' | 'GPU' | 'CPU';

export interface HandTrackingFrame {
  timestampMs: number;
  fps: number;
  delegate: TrackingDelegate;
  hands: TrackedHand[];
}

export type CameraStatus = 'idle' | 'starting' | 'active' | 'error';

export type CameraErrorCode =
  | 'PERMISSION_DENIED'
  | 'NOT_FOUND'
  | 'DEVICE_BUSY'
  | 'UNSUPPORTED'
  | 'UNKNOWN';

export interface CameraError {
  code: CameraErrorCode;
  message: string;
}

export interface CameraDeviceOption {
  deviceId: string;
  label: string;
}

export type TrackingStatus = 'idle' | 'loading' | 'ready' | 'error';

export type LeftHandControlMode = 'sustain' | 'octave' | 'volume' | 'off';

export interface RightHandGestureState {
  detected: boolean;
  indexTip: Vec2 | null;
  thumbTip: Vec2 | null;
  /** Scale-normalized distance: dist(thumbTip, indexTip) / handScale. */
  pinchRatio: number;
  isPinching: boolean;
  velocity: number;
  handScale: number;
}

export interface LeftHandGestureState {
  detected: boolean;
  indexTip: Vec2 | null;
  pinchRatio: number;
  isPinching: boolean;
  /** Normalized vertical height: 0 at bottom, 1 at top. */
  heightNormalized: number;
  sustainActive: boolean;
  octaveOffset: -1 | 0 | 1;
  expressionVolume: number;
}

export interface GestureFrame {
  timestampMs: number;
  right: RightHandGestureState;
  left: LeftHandGestureState;
}

export interface PinchEvent {
  side: HandSide;
  position: Vec2;
  velocity: number;
  timestampMs: number;
}

export interface CalibrationBox {
  /** Normalized [0..1] in visual (mirrored) space */
  left: number;
  right: number;
  top: number;
  bottom: number;
  updatedAt: number;
}

export type CalibrationStep = 'idle' | 'top-left' | 'bottom-right';

export type RootNoteName = 'C' | 'D' | 'E' | 'F' | 'G' | 'A' | 'B';

export type KeyLayoutId =
  | 'major-2oct'
  | 'major-1oct'
  | 'minor-2oct'
  | 'pentatonic-2oct'
  | 'blues-2oct';

export type PlayMode = 'lock' | 'glide';

export interface StudioPreferences {
  instrumentId: InstrumentId;
  rootNote: RootNoteName;
  keyLayoutId: KeyLayoutId;
  chordMode: boolean;
  playMode: PlayMode;
  airQuickBar: boolean;
  leftControlMode: LeftHandControlMode;
  pinchSensitivity: PinchSensitivityPreset;
  masterVolume: number;
  reverbWet: number;
  delayWet: number;
  metronomeBpm: number;
  mirrored: boolean;
  swapHands: boolean;
  showLandmarks: boolean;
  trackingDelegatePref: TrackingDelegatePreference;
  locale: 'en' | 'km';
}

export interface PianoKeyDef {
  index: number;
  noteName: string; // e.g. "C4" or "KICK"
  label: string; // e.g. "C" or "KICK"
  sublabel?: string; // e.g. "4" or "BD"
  octave: number;
  midi: number;
  leftNorm: number; // within calibration box [0..1]
  rightNorm: number;
  topNorm: number; // within calibration box [0..1]
  bottomNorm: number;
}

export interface SpatialMappingState {
  insideZone: boolean;
  hoveredKeyIndex: number | null;
  hoveredKey: PianoKeyDef | null;
  normalizedInZone: Vec2 | null;
}

export type InstrumentId = 'air-piano' | 'air-synth' | 'air-drums' | 'air-bass';

export interface NoteEvent {
  note: string;
  midi: number;
  velocity: number;
  source: 'air' | 'ui' | 'playback';
  timestampMs: number;
}

export interface RecordedNoteEvent {
  type: 'noteOn' | 'noteOff';
  note: string;
  midi: number;
  velocity: number;
  timeOffsetMs: number;
}

export type PinchSensitivityPreset = 'tight' | 'balanced' | 'easy';

export interface RecordedTake {
  id: string;
  name: string;
  createdAt: number;
  durationMs: number;
  instrument: InstrumentId;
  events: RecordedNoteEvent[];
  audioBlob?: Blob;
  audioMimeType?: string;
}

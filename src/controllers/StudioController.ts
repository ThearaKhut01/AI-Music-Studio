import { AudioEngine } from '@/engines/AudioEngine';
import { CameraEngine } from '@/engines/CameraEngine';
import { TypedEventBus } from '@/engines/EventBus';
import { GestureEngine } from '@/engines/GestureEngine';
import { HandTrackingEngine } from '@/engines/HandTrackingEngine';
import { InstrumentEngine } from '@/engines/InstrumentEngine';
import {
  MidiOutputEngine,
  type MidiOutputOption,
  type MidiOutputStatus,
} from '@/engines/MidiOutputEngine';
import { RecordingEngine } from '@/engines/RecordingEngine';
import { buildDiatonicTriad, SpatialMappingEngine } from '@/engines/SpatialMappingEngine';
import { VideoRecordingEngine } from '@/engines/VideoRecordingEngine';
import type {
  CalibrationBox,
  CalibrationStep,
  CameraDeviceOption,
  CameraError,
  CameraStatus,
  GestureFrame,
  HandTrackingFrame,
  InstrumentId,
  KeyLayoutId,
  LeftHandControlMode,
  PianoKeyDef,
  PinchSensitivityPreset,
  PlayMode,
  RecordedTake,
  RootNoteName,
  SpatialMappingState,
  TrackingDelegate,
  TrackingDelegatePreference,
  TrackingStatus,
  Vec2,
} from '@/engines/types';
import { StorageService } from '@/services/StorageService';

export type AirQuickActionId = InstrumentId | 'chord-toggle';

export interface AirQuickSlot {
  id: AirQuickActionId;
  label: string;
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export function computeAirQuickSlots(box: CalibrationBox): AirQuickSlot[] {
  const bottom = Math.max(0.12, box.top - 0.018);
  const top = Math.max(0.03, bottom - 0.105);
  const width = Math.max(0.2, box.right - box.left);
  const items: Array<{ id: AirQuickActionId; label: string }> = [
    { id: 'air-piano', label: 'PIANO' },
    { id: 'air-synth', label: 'SYNTH' },
    { id: 'air-drums', label: 'DRUMS' },
    { id: 'air-bass', label: 'BASS' },
    { id: 'chord-toggle', label: 'CHORD' },
  ];
  const slotW = width / items.length;
  return items.map((item, i) => ({
    ...item,
    left: box.left + i * slotW,
    right: box.left + (i + 1) * slotW,
    top,
    bottom,
  }));
}

export function hitTestAirQuickBar(point: Vec2 | null, box: CalibrationBox): AirQuickActionId | null {
  if (!point) return null;
  const slots = computeAirQuickSlots(box);
  for (const s of slots) {
    if (point.x >= s.left && point.x <= s.right && point.y >= s.top && point.y <= s.bottom) {
      return s.id;
    }
  }
  return null;
}

export interface StudioSnapshot {
  cameraStatus: CameraStatus;
  cameraError: CameraError | null;
  cameras: CameraDeviceOption[];
  selectedCameraId: string | null;
  mirrored: boolean;
  swapHands: boolean;
  showLandmarks: boolean;
  trackingStatus: TrackingStatus;
  trackingError: string | null;
  trackingDelegate: TrackingDelegate;
  trackingDelegatePref: TrackingDelegatePreference;
  audioUnlocked: boolean;
  masterVolume: number;
  reverbWet: number;
  delayWet: number;
  outputLevel: number;
  fps: number;
  handsCount: number;
  rightDetected: boolean;
  rightPinching: boolean;
  rightPinchRatio: number;
  pinchSensitivity: PinchSensitivityPreset;
  leftDetected: boolean;
  leftPinching: boolean;
  leftControlMode: LeftHandControlMode;
  sustainActive: boolean;
  octaveOffset: -1 | 0 | 1;
  instrumentId: InstrumentId;
  synthFilterNorm: number;
  metronomeEnabled: boolean;
  metronomeBpm: number;
  metronomeBeat: number;
  rootNote: RootNoteName;
  chordMode: boolean;
  playMode: PlayMode;
  airQuickBar: boolean;
  locale: 'en' | 'km';
  keyLayoutId: KeyLayoutId;
  keys: PianoKeyDef[];
  calibrationBox: CalibrationBox;
  calibrationStep: CalibrationStep;
  hoveredKeyIndex: number | null;
  leftHoveredKeyIndex: number | null;
  hoveredNote: string | null;
  activeNotes: string[];
  isRecording: boolean;
  playingTakeIds: string[];
  loopEnabled: boolean;
  takes: RecordedTake[];
  midiStatus: MidiOutputStatus;
  midiOutputs: MidiOutputOption[];
  selectedMidiOutputId: string | null;
  isVideoRecording: boolean;
  videoRecordingElapsedMs: number;
}

export interface LiveRenderPayload {
  instrumentId: InstrumentId;
  chordMode: boolean;
  airQuickBar: boolean;
  hoveredQuickAction: AirQuickActionId | null;
  trackingFrame: HandTrackingFrame | null;
  gestureFrame: GestureFrame | null;
  spatial: SpatialMappingState;
  leftSpatial: SpatialMappingState;
  calibrationBox: CalibrationBox;
  calibrationStep: CalibrationStep;
  pendingTopLeft: Vec2 | null;
  keys: PianoKeyDef[];
  activeNotes: string[];
  showLandmarks: boolean;
}

export interface StudioControllerEvents {
  snapshot: StudioSnapshot;
  render: LiveRenderPayload;
}

export class StudioController {
  readonly events = new TypedEventBus<StudioControllerEvents>();

  readonly storage = new StorageService();
  readonly camera = new CameraEngine();
  readonly tracking = new HandTrackingEngine();
  readonly gesture = new GestureEngine();
  readonly spatial = new SpatialMappingEngine();
  readonly audio = new AudioEngine();
  readonly instrument = new InstrumentEngine(this.audio);
  readonly midiOut = new MidiOutputEngine();
  readonly recording = new RecordingEngine(this.storage, this.audio, this.instrument);
  readonly videoRecording = new VideoRecordingEngine(this.audio);

  private mirrored = true;
  private swapHands = false;
  private showLandmarks = true;
  private chordMode = false;
  private playMode: PlayMode = 'lock';
  private airQuickBar = true;
  private hoveredQuickAction: AirQuickActionId | null = null;
  private locale: 'en' | 'km' = 'en';
  private cameraError: CameraError | null = null;
  private cameras: CameraDeviceOption[] = [];
  private trackingError: string | null = null;

  private lastTrackingFrame: HandTrackingFrame | null = null;
  private lastGestureFrame: GestureFrame | null = null;
  private lastSpatial: SpatialMappingState = {
    insideZone: false,
    hoveredKeyIndex: null,
    hoveredKey: null,
    normalizedInZone: null,
  };
  private lastLeftSpatial: SpatialMappingState = {
    insideZone: false,
    hoveredKeyIndex: null,
    hoveredKey: null,
    normalizedInZone: null,
  };

  private activeAirNotes: string[] = [];
  private activeAirKeyIndex: number | null = null;
  private lastUiEmitMs = 0;
  private visibilityHandler: (() => void) | null = null;
  private meterTimer: number | null = null;
  private disposed = false;

  constructor() {
    this.wireEngines();
    void this.hydrateFromStorage();

    if (typeof document !== 'undefined') {
      this.visibilityHandler = () => {
        if (document.hidden) {
          this.panicAllNotesOff();
        }
      };
      document.addEventListener('visibilitychange', this.visibilityHandler);
    }

    if (typeof window !== 'undefined') {
      this.meterTimer = window.setInterval(() => {
        if (!this.disposed && this.audio.isUnlocked()) {
          this.emitSnapshot(true);
        }
      }, 90);
    }
  }

  private async hydrateFromStorage(): Promise<void> {
    const [savedBox, savedPrefs] = await Promise.all([
      this.storage.loadCalibration(),
      this.storage.loadPreferences(),
    ]);
    if (savedBox) {
      this.spatial.setCalibrationBox(savedBox);
    }
    if (savedPrefs) {
      if (savedPrefs.instrumentId) {
        this.instrument.setInstrument(savedPrefs.instrumentId);
        this.spatial.setInstrument(savedPrefs.instrumentId);
      }
      if (savedPrefs.rootNote) this.spatial.setRootNote(savedPrefs.rootNote);
      if (savedPrefs.keyLayoutId) this.spatial.setLayout(savedPrefs.keyLayoutId);
      if (typeof savedPrefs.chordMode === 'boolean') this.chordMode = savedPrefs.chordMode;
      if (savedPrefs.playMode === 'lock' || savedPrefs.playMode === 'glide') {
        this.playMode = savedPrefs.playMode;
      }
      if (typeof savedPrefs.airQuickBar === 'boolean') this.airQuickBar = savedPrefs.airQuickBar;
      if (savedPrefs.leftControlMode) this.gesture.setLeftControlMode(savedPrefs.leftControlMode);
      if (savedPrefs.pinchSensitivity) this.gesture.setSensitivityPreset(savedPrefs.pinchSensitivity);
      if (typeof savedPrefs.masterVolume === 'number') this.audio.setMasterVolume(savedPrefs.masterVolume);
      if (typeof savedPrefs.reverbWet === 'number') this.audio.setReverbWet(savedPrefs.reverbWet);
      if (typeof savedPrefs.delayWet === 'number') this.audio.setDelayWet(savedPrefs.delayWet);
      if (typeof savedPrefs.metronomeBpm === 'number') this.audio.setMetronomeBpm(savedPrefs.metronomeBpm);
      if (typeof savedPrefs.mirrored === 'boolean') {
        this.mirrored = savedPrefs.mirrored;
        this.tracking.setMirrored(savedPrefs.mirrored);
        this.videoRecording.setMirrored(savedPrefs.mirrored);
      }
      if (typeof savedPrefs.swapHands === 'boolean') {
        this.swapHands = savedPrefs.swapHands;
        this.tracking.setSwapHands(savedPrefs.swapHands);
      }
      if (typeof savedPrefs.showLandmarks === 'boolean') {
        this.showLandmarks = savedPrefs.showLandmarks;
      }
      if (
        savedPrefs.trackingDelegatePref === 'auto' ||
        savedPrefs.trackingDelegatePref === 'GPU' ||
        savedPrefs.trackingDelegatePref === 'CPU'
      ) {
        void this.tracking.setDelegatePreference(savedPrefs.trackingDelegatePref);
      }
      if (savedPrefs.locale === 'en' || savedPrefs.locale === 'km') {
        this.locale = savedPrefs.locale;
      }
    }
    await this.recording.loadTakes();
    await this.camera.enumerateDevices();
    this.emitSnapshot(true);
  }

  private persistPreferences(): void {
    void this.storage.savePreferences({
      instrumentId: this.instrument.getInstrumentId(),
      rootNote: this.spatial.getRootNote(),
      keyLayoutId: this.spatial.getLayoutId(),
      chordMode: this.chordMode,
      playMode: this.playMode,
      airQuickBar: this.airQuickBar,
      leftControlMode: this.gesture.getLeftControlMode(),
      pinchSensitivity: this.gesture.getSensitivityPreset(),
      masterVolume: this.audio.getMasterVolume(),
      reverbWet: this.audio.getReverbWet(),
      delayWet: this.audio.getDelayWet(),
      metronomeBpm: this.audio.getMetronomeBpm(),
      mirrored: this.mirrored,
      swapHands: this.swapHands,
      showLandmarks: this.showLandmarks,
      trackingDelegatePref: this.tracking.getDelegatePreference(),
      locale: this.locale,
    });
  }

  private wireEngines(): void {
    this.camera.events.on('status', () => {
      if (this.camera.getStatus() === 'active') {
        this.cameraError = null;
      }
      this.emitSnapshot(true);
    });

    this.camera.events.on('error', (err) => {
      this.cameraError = err;
      this.emitSnapshot(true);
    });

    this.camera.events.on('devicesChanged', (devices) => {
      this.cameras = devices;
      this.emitSnapshot(true);
    });

    this.camera.events.on('streamReady', () => {
      const video = this.camera.getVideoElement();
      if (video && this.tracking.getStatus() === 'ready') {
        this.tracking.startTracking(video);
      }
    });

    this.tracking.events.on('status', (status) => {
      if (status === 'ready') {
        this.trackingError = null;
        const video = this.camera.getVideoElement();
        if (video && this.camera.getStatus() === 'active') {
          this.tracking.startTracking(video);
        }
      }
      this.emitSnapshot(true);
    });

    this.tracking.events.on('error', (msg) => {
      this.trackingError = msg;
      this.emitSnapshot(true);
    });

    this.tracking.events.on('delegate', () => {
      this.emitSnapshot(true);
    });

    this.tracking.events.on('frame', (frame) => {
      this.lastTrackingFrame = frame;
      const gestureFrame = this.gesture.processFrame(frame);
      this.lastGestureFrame = gestureFrame;
      this.lastSpatial = this.spatial.mapPoint(gestureFrame.right.indexTip, 'right');

      if (this.instrument.getInstrumentId() === 'air-drums') {
        this.lastLeftSpatial = this.spatial.mapPoint(gestureFrame.left.indexTip, 'left');
      } else {
        this.lastLeftSpatial = {
          insideZone: false,
          hoveredKeyIndex: null,
          hoveredKey: null,
          normalizedInZone: null,
        };
      }

      if (
        this.instrument.getInstrumentId() === 'air-synth' &&
        this.lastSpatial.insideZone &&
        this.lastSpatial.normalizedInZone
      ) {
        // Higher hand position (smaller ny) opens the synth filter cutoff
        this.instrument.setSynthFilterNormalized(1 - this.lastSpatial.normalizedInZone.y);
      }

      // Air Quick-Bar hover detection above the play zone
      this.hoveredQuickAction =
        this.airQuickBar && this.spatial.getCalibrationStep() === 'idle'
          ? hitTestAirQuickBar(gestureFrame.right.indexTip, this.spatial.getCalibrationBox())
          : null;

      // Legato Glide / Slide mode: holding pinch while sliding across keys triggers each new key
      if (
        this.playMode === 'glide' &&
        gestureFrame.right.isPinching &&
        this.instrument.getInstrumentId() !== 'air-drums' &&
        this.spatial.getCalibrationStep() === 'idle' &&
        this.lastSpatial.insideZone &&
        this.lastSpatial.hoveredKey &&
        this.lastSpatial.hoveredKey.index !== this.activeAirKeyIndex
      ) {
        this.triggerMelodicAirKey(this.lastSpatial.hoveredKey.index, gestureFrame.right.velocity || 0.72);
      }

      this.emitRender();

      // Throttle routine HUD telemetry updates to ~15Hz
      const now = performance.now();
      if (now - this.lastUiEmitMs >= 65) {
        this.lastUiEmitMs = now;
        this.emitSnapshot(false);
      }
    });

    this.gesture.events.on('pinchStart', (ev) => {
      // Two-hand Air Drums support: left hand can strike drum pads directly
      if (ev.side === 'Left') {
        if (
          this.instrument.getInstrumentId() === 'air-drums' &&
          this.spatial.getCalibrationStep() === 'idle'
        ) {
          const mappedLeft = this.spatial.mapPoint(ev.position, 'left');
          if (mappedLeft.insideZone && mappedLeft.hoveredKey) {
            this.instrument.noteOn(
              mappedLeft.hoveredKey.noteName,
              mappedLeft.hoveredKey.midi,
              ev.velocity,
              'air',
            );
            this.emitSnapshot(true);
          }
        }
        return;
      }

      // Hands-free calibration capture on right-hand pinch
      if (this.spatial.getCalibrationStep() !== 'idle') {
        const completed = this.spatial.captureCalibrationPoint(ev.position);
        if (completed) {
          void this.storage.saveCalibration(completed);
          this.playCalibrationCue('G5', 79);
        } else {
          this.playCalibrationCue('C5', 72);
        }
        this.emitRender();
        this.emitSnapshot(true);
        return;
      }

      // Hands-free Air Quick-Bar selection on right-hand pinch
      if (this.airQuickBar) {
        const action = hitTestAirQuickBar(ev.position, this.spatial.getCalibrationBox());
        if (action) {
          if (action === 'chord-toggle') {
            this.setChordMode(!this.chordMode);
          } else {
            this.setInstrument(action);
          }
          this.playCalibrationCue('E5', 76);
          return;
        }
      }

      const mapped = this.spatial.mapPoint(ev.position, 'right');
      if (mapped.insideZone && mapped.hoveredKey) {
        if (this.instrument.getInstrumentId() === 'air-drums') {
          this.instrument.noteOn(mapped.hoveredKey.noteName, mapped.hoveredKey.midi, ev.velocity, 'air');
        } else {
          this.triggerMelodicAirKey(mapped.hoveredKey.index, ev.velocity);
        }
        this.emitSnapshot(true);
      }
    });

    this.gesture.events.on('pinchEnd', (ev) => {
      if (ev.side !== 'Right') return;
      if (this.activeAirNotes.length > 0) {
        this.releaseActiveAirNotes();
        this.emitSnapshot(true);
      }
    });

    this.gesture.events.on('sustainChange', (active) => {
      this.instrument.setSustain(active);
      this.midiOut.sendSustain(active);
      this.emitSnapshot(true);
    });

    this.gesture.events.on('octaveChange', (offset) => {
      this.spatial.setOctaveOffset(offset);
      this.emitRender();
      this.emitSnapshot(true);
    });

    this.gesture.events.on('expressionVolumeChange', (vol) => {
      this.audio.setExpressionVolume(vol);
      this.emitSnapshot(false);
    });

    this.instrument.events.on('noteOn', (ev) => {
      if (ev.source !== 'playback') {
        this.recording.captureNoteOn(ev.note, ev.midi, ev.velocity);
      }
      this.midiOut.sendNoteOn(ev.midi, ev.velocity, this.instrument.getInstrumentId());
      this.emitRender();
      this.emitSnapshot(true);
    });

    this.instrument.events.on('noteOff', (ev) => {
      this.recording.captureNoteOff(ev.note, ev.midi);
      this.midiOut.sendNoteOff(ev.midi, this.instrument.getInstrumentId());
      this.emitRender();
      this.emitSnapshot(true);
    });

    this.instrument.events.on('activeNotesChanged', () => {
      this.emitRender();
      this.emitSnapshot(true);
    });

    this.audio.events.on('unlocked', () => {
      this.emitSnapshot(true);
    });

    this.audio.events.on('metronomeChange', () => {
      this.emitSnapshot(true);
    });

    this.instrument.events.on('instrumentChanged', () => {
      this.emitRender();
      this.emitSnapshot(true);
    });

    this.spatial.events.on('calibrationChange', () => {
      this.emitRender();
      this.emitSnapshot(true);
    });

    this.spatial.events.on('calibrationStepChange', () => {
      this.emitRender();
      this.emitSnapshot(true);
    });

    this.spatial.events.on('layoutChange', () => {
      this.emitRender();
      this.emitSnapshot(true);
    });

    this.recording.events.on('recordingChange', () => this.emitSnapshot(true));
    this.recording.events.on('playingTakeIdsChange', () => this.emitSnapshot(true));
    this.recording.events.on('loopChange', () => this.emitSnapshot(true));
    this.recording.events.on('takesChanged', () => this.emitSnapshot(true));

    this.midiOut.events.on('status', () => this.emitSnapshot(true));
    this.midiOut.events.on('outputsChanged', () => this.emitSnapshot(true));
    this.midiOut.events.on('selectedOutputChanged', () => this.emitSnapshot(true));

    this.videoRecording.events.on('recordingChange', () => this.emitSnapshot(true));
    this.videoRecording.events.on('elapsedChange', () => this.emitSnapshot(true));
  }

  private triggerMelodicAirKey(keyIndex: number, velocity: number): void {
    const keys = this.spatial.getKeys();
    const key = keys[keyIndex];
    if (!key) return;
    this.releaseActiveAirNotes();
    const notesToPlay = this.chordMode
      ? buildDiatonicTriad(keys, keyIndex)
      : [{ noteName: key.noteName, midi: key.midi }];
    this.activeAirNotes = notesToPlay.map((n) => n.noteName);
    this.activeAirKeyIndex = keyIndex;
    const vel = this.chordMode ? velocity * 0.82 : velocity;
    for (const n of notesToPlay) {
      this.instrument.noteOn(n.noteName, n.midi, vel, 'air');
    }
  }

  private releaseActiveAirNotes(): void {
    for (const note of this.activeAirNotes) {
      this.instrument.noteOff(note);
    }
    this.activeAirNotes = [];
    this.activeAirKeyIndex = null;
  }

  private playCalibrationCue(note: string, midi: number): void {
    if (!this.audio.isUnlocked()) return;
    this.instrument.noteOn(note, midi, 0.45, 'ui');
    window.setTimeout(() => {
      this.instrument.noteOff(note);
    }, 160);
  }

  attachVideoElement(video: HTMLVideoElement | null, overlayCanvas: HTMLCanvasElement | null = null): void {
    this.camera.attachVideoElement(video);
    this.videoRecording.attachSources(video, overlayCanvas);
  }

  async startStudio(deviceId?: string): Promise<void> {
    const [, stream, trackingOk] = await Promise.all([
      this.audio.unlock(),
      this.camera.start(deviceId),
      this.tracking.initialize(),
    ]);

    const video = this.camera.getVideoElement();
    if (stream && trackingOk && video) {
      this.tracking.startTracking(video);
    }
    this.emitSnapshot(true);
  }

  stopStudio(): void {
    this.videoRecording.stop();
    this.tracking.stopTracking();
    this.camera.stop();
    this.gesture.reset();
    this.activeAirNotes = [];
    this.instrument.releaseAll();
    this.lastTrackingFrame = null;
    this.lastGestureFrame = null;
    this.lastSpatial = {
      insideZone: false,
      hoveredKeyIndex: null,
      hoveredKey: null,
      normalizedInZone: null,
    };
    this.emitRender();
    this.emitSnapshot(true);
  }

  async switchCamera(deviceId: string): Promise<void> {
    if (this.camera.getStatus() === 'active') {
      await this.startStudio(deviceId);
    } else {
      await this.camera.start(deviceId);
    }
  }

  async unlockAudio(): Promise<boolean> {
    return this.audio.unlock();
  }

  panicAllNotesOff(): void {
    this.activeAirNotes = [];
    this.instrument.setSustain(false);
    this.instrument.releaseAll();
    this.midiOut.sendAllNotesOff();
    this.recording.stopPlayback();
    this.emitSnapshot(true);
  }

  async scanMidiOutputs(): Promise<void> {
    await this.midiOut.initialize();
    this.emitSnapshot(true);
  }

  selectMidiOutput(outputId: string | null): void {
    this.midiOut.selectOutput(outputId);
    this.emitSnapshot(true);
  }

  setMirrored(mirrored: boolean): void {
    this.mirrored = mirrored;
    this.tracking.setMirrored(mirrored);
    this.videoRecording.setMirrored(mirrored);
    this.persistPreferences();
    this.emitSnapshot(true);
  }

  setSwapHands(swap: boolean): void {
    this.swapHands = swap;
    this.tracking.setSwapHands(swap);
    this.gesture.reset();
    this.releaseActiveAirNotes();
    this.persistPreferences();
    this.emitSnapshot(true);
  }

  startVideoRecording(): void {
    this.videoRecording.start();
  }

  stopVideoRecording(): void {
    this.videoRecording.stop();
  }

  async setTrackingDelegatePreference(pref: TrackingDelegatePreference): Promise<void> {
    await this.tracking.setDelegatePreference(pref);
    this.persistPreferences();
    this.emitSnapshot(true);
  }

  setShowLandmarks(show: boolean): void {
    this.showLandmarks = show;
    this.persistPreferences();
    this.emitRender();
    this.emitSnapshot(true);
  }

  setLocale(locale: 'en' | 'km'): void {
    this.locale = locale;
    this.persistPreferences();
    this.emitSnapshot(true);
  }

  setMasterVolume(vol: number): void {
    this.audio.setMasterVolume(vol);
    this.persistPreferences();
    this.emitSnapshot(true);
  }

  setReverbWet(wet: number): void {
    this.audio.setReverbWet(wet);
    this.persistPreferences();
    this.emitSnapshot(true);
  }

  setDelayWet(wet: number): void {
    this.audio.setDelayWet(wet);
    this.persistPreferences();
    this.emitSnapshot(true);
  }

  setInstrument(instrumentId: InstrumentId): void {
    this.activeAirNotes = [];
    this.instrument.setInstrument(instrumentId);
    this.spatial.setInstrument(instrumentId);
    this.persistPreferences();
    this.emitRender();
    this.emitSnapshot(true);
  }

  setRootNote(root: RootNoteName): void {
    this.releaseActiveAirNotes();
    this.spatial.setRootNote(root);
    this.persistPreferences();
    this.emitRender();
    this.emitSnapshot(true);
  }

  setChordMode(enabled: boolean): void {
    this.releaseActiveAirNotes();
    this.chordMode = enabled;
    this.persistPreferences();
    this.emitRender();
    this.emitSnapshot(true);
  }

  setPlayMode(mode: PlayMode): void {
    this.playMode = mode;
    this.persistPreferences();
    this.emitSnapshot(true);
  }

  setAirQuickBar(enabled: boolean): void {
    this.airQuickBar = enabled;
    if (!enabled) this.hoveredQuickAction = null;
    this.persistPreferences();
    this.emitRender();
    this.emitSnapshot(true);
  }

  exportTakeMidi(takeId: string): void {
    this.recording.exportTakeMidi(takeId, this.audio.getMetronomeBpm());
  }

  async setMetronomeEnabled(enabled: boolean): Promise<void> {
    await this.audio.setMetronomeEnabled(enabled);
    this.emitSnapshot(true);
  }

  setMetronomeBpm(bpm: number): void {
    this.audio.setMetronomeBpm(bpm);
    this.persistPreferences();
    this.emitSnapshot(true);
  }

  exportTakeJson(takeId: string): void {
    this.recording.exportTakeJson(takeId);
  }

  exportTakeAudio(takeId: string): void {
    this.recording.exportTakeAudio(takeId);
  }

  setLoopEnabled(enabled: boolean): void {
    this.recording.setLoopEnabled(enabled);
  }

  setPinchSensitivity(preset: PinchSensitivityPreset): void {
    this.gesture.setSensitivityPreset(preset);
    this.persistPreferences();
    this.emitSnapshot(true);
  }

  setKeyLayout(layout: KeyLayoutId): void {
    this.spatial.setLayout(layout);
    this.persistPreferences();
    this.emitSnapshot(true);
  }

  setLeftControlMode(mode: LeftHandControlMode): void {
    this.gesture.setLeftControlMode(mode);
    if (mode !== 'octave') {
      this.spatial.setOctaveOffset(0);
    }
    this.persistPreferences();
    this.emitSnapshot(true);
  }

  startCalibration(): void {
    this.spatial.startCalibration();
    this.emitRender();
    this.emitSnapshot(true);
  }

  cancelCalibration(): void {
    this.spatial.cancelCalibration();
    this.emitRender();
    this.emitSnapshot(true);
  }

  captureCalibrationManual(): void {
    const tip = this.lastGestureFrame?.right.indexTip;
    if (!tip) return;
    const completed = this.spatial.captureCalibrationPoint(tip);
    if (completed) {
      void this.storage.saveCalibration(completed);
      this.playCalibrationCue('G5', 79);
    } else {
      this.playCalibrationCue('C5', 72);
    }
    this.emitRender();
    this.emitSnapshot(true);
  }

  resetCalibration(): void {
    const box = this.spatial.resetCalibration();
    void this.storage.saveCalibration(box);
    this.emitRender();
    this.emitSnapshot(true);
  }

  async auditionNoteOn(note: string, midi: number): Promise<void> {
    if (!this.audio.isUnlocked()) {
      await this.audio.unlock();
    }
    this.instrument.noteOn(note, midi, 0.78, 'ui');
  }

  auditionNoteOff(note: string): void {
    this.instrument.noteOff(note);
  }

  startRecording(): void {
    this.recording.startRecording();
  }

  async stopRecording(): Promise<void> {
    await this.recording.stopRecording();
  }

  async playTake(takeId: string): Promise<void> {
    if (!this.audio.isUnlocked()) {
      await this.audio.unlock();
    }
    this.recording.playTake(takeId);
  }

  stopTake(takeId: string): void {
    this.recording.stopTake(takeId);
  }

  stopPlayback(): void {
    this.recording.stopPlayback();
  }

  async deleteTake(takeId: string): Promise<void> {
    await this.recording.deleteTake(takeId);
  }

  getSnapshot(): StudioSnapshot {
    return {
      cameraStatus: this.camera.getStatus(),
      cameraError: this.cameraError,
      cameras: this.cameras,
      selectedCameraId: this.camera.getActiveDeviceId(),
      mirrored: this.mirrored,
      swapHands: this.swapHands,
      showLandmarks: this.showLandmarks,
      trackingStatus: this.tracking.getStatus(),
      trackingError: this.trackingError,
      trackingDelegate: this.tracking.getDelegate(),
      trackingDelegatePref: this.tracking.getDelegatePreference(),
      audioUnlocked: this.audio.isUnlocked(),
      masterVolume: this.audio.getMasterVolume(),
      reverbWet: this.audio.getReverbWet(),
      delayWet: this.audio.getDelayWet(),
      outputLevel: this.audio.getOutputLevelNormalized(),
      fps: this.lastTrackingFrame?.fps ?? 0,
      handsCount: this.lastTrackingFrame?.hands.length ?? 0,
      rightDetected: this.lastGestureFrame?.right.detected ?? false,
      rightPinching: this.lastGestureFrame?.right.isPinching ?? false,
      rightPinchRatio: this.lastGestureFrame?.right.pinchRatio ?? 1,
      pinchSensitivity: this.gesture.getSensitivityPreset(),
      leftDetected: this.lastGestureFrame?.left.detected ?? false,
      leftPinching: this.lastGestureFrame?.left.isPinching ?? false,
      leftControlMode: this.gesture.getLeftControlMode(),
      sustainActive: this.instrument.isSustainActive(),
      octaveOffset: this.spatial.getOctaveOffset(),
      instrumentId: this.instrument.getInstrumentId(),
      synthFilterNorm: this.instrument.getSynthFilterNormalized(),
      metronomeEnabled: this.audio.isMetronomeEnabled(),
      metronomeBpm: this.audio.getMetronomeBpm(),
      metronomeBeat: this.audio.getMetronomeBeat(),
      rootNote: this.spatial.getRootNote(),
      chordMode: this.chordMode,
      playMode: this.playMode,
      airQuickBar: this.airQuickBar,
      locale: this.locale,
      keyLayoutId: this.spatial.getLayoutId(),
      keys: this.spatial.getKeys(),
      calibrationBox: this.spatial.getCalibrationBox(),
      calibrationStep: this.spatial.getCalibrationStep(),
      hoveredKeyIndex: this.lastSpatial.hoveredKeyIndex,
      leftHoveredKeyIndex: this.lastLeftSpatial.hoveredKeyIndex,
      hoveredNote: this.lastSpatial.hoveredKey?.noteName ?? null,
      activeNotes: this.instrument.getActiveNotes(),
      isRecording: this.recording.getIsRecording(),
      playingTakeIds: this.recording.getPlayingTakeIds(),
      loopEnabled: this.recording.isLoopEnabled(),
      takes: this.recording.getTakes(),
      midiStatus: this.midiOut.getStatus(),
      midiOutputs: this.midiOut.getOutputs(),
      selectedMidiOutputId: this.midiOut.getSelectedOutputId(),
      isVideoRecording: this.videoRecording.getIsRecording(),
      videoRecordingElapsedMs: this.videoRecording.getElapsedMs(),
    };
  }

  private emitSnapshot(force: boolean): void {
    if (this.disposed) return;
    if (force) {
      this.lastUiEmitMs = performance.now();
    }
    this.events.emit('snapshot', this.getSnapshot());
  }

  private emitRender(): void {
    if (this.disposed) return;
    this.events.emit('render', {
      instrumentId: this.instrument.getInstrumentId(),
      chordMode: this.chordMode,
      airQuickBar: this.airQuickBar,
      hoveredQuickAction: this.hoveredQuickAction,
      trackingFrame: this.lastTrackingFrame,
      gestureFrame: this.lastGestureFrame,
      spatial: this.lastSpatial,
      leftSpatial: this.lastLeftSpatial,
      calibrationBox: this.spatial.getCalibrationBox(),
      calibrationStep: this.spatial.getCalibrationStep(),
      pendingTopLeft: this.spatial.getPendingTopLeft(),
      keys: this.spatial.getKeys(),
      activeNotes: this.instrument.getActiveNotes(),
      showLandmarks: this.showLandmarks,
    });
  }

  dispose(): void {
    this.disposed = true;
    if (this.meterTimer !== null) {
      window.clearInterval(this.meterTimer);
      this.meterTimer = null;
    }
    if (this.visibilityHandler && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.visibilityHandler);
    }
    this.videoRecording.dispose();
    this.recording.dispose();
    this.midiOut.dispose();
    this.instrument.dispose();
    this.audio.dispose();
    this.tracking.dispose();
    this.camera.dispose();
    this.events.clear();
  }
}

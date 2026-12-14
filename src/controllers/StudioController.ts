import { AudioEngine } from '@/engines/AudioEngine';
import { CameraEngine } from '@/engines/CameraEngine';
import { TypedEventBus } from '@/engines/EventBus';
import { GestureEngine } from '@/engines/GestureEngine';
import { HandTrackingEngine } from '@/engines/HandTrackingEngine';
import { InstrumentEngine } from '@/engines/InstrumentEngine';
import { RecordingEngine } from '@/engines/RecordingEngine';
import { SpatialMappingEngine } from '@/engines/SpatialMappingEngine';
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
  RecordedTake,
  SpatialMappingState,
  TrackingDelegate,
  TrackingStatus,
  Vec2,
} from '@/engines/types';
import { StorageService } from '@/services/StorageService';

export interface StudioSnapshot {
  cameraStatus: CameraStatus;
  cameraError: CameraError | null;
  cameras: CameraDeviceOption[];
  selectedCameraId: string | null;
  mirrored: boolean;
  showLandmarks: boolean;
  trackingStatus: TrackingStatus;
  trackingError: string | null;
  trackingDelegate: TrackingDelegate;
  audioUnlocked: boolean;
  masterVolume: number;
  reverbWet: number;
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
  keyLayoutId: KeyLayoutId;
  keys: PianoKeyDef[];
  calibrationBox: CalibrationBox;
  calibrationStep: CalibrationStep;
  hoveredKeyIndex: number | null;
  leftHoveredKeyIndex: number | null;
  hoveredNote: string | null;
  activeNotes: string[];
  isRecording: boolean;
  playingTakeId: string | null;
  loopEnabled: boolean;
  takes: RecordedTake[];
}

export interface LiveRenderPayload {
  instrumentId: InstrumentId;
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
  readonly recording = new RecordingEngine(this.storage, this.audio, this.instrument);

  private mirrored = true;
  private showLandmarks = true;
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

  private activeAirNote: string | null = null;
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
    const savedBox = await this.storage.loadCalibration();
    if (savedBox) {
      this.spatial.setCalibrationBox(savedBox);
    }
    await this.recording.loadTakes();
    await this.camera.enumerateDevices();
    this.emitSnapshot(true);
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

      const mapped = this.spatial.mapPoint(ev.position, 'right');
      if (mapped.insideZone && mapped.hoveredKey) {
        if (this.instrument.getInstrumentId() !== 'air-drums') {
          if (this.activeAirNote && this.activeAirNote !== mapped.hoveredKey.noteName) {
            this.instrument.noteOff(this.activeAirNote);
          }
          this.activeAirNote = mapped.hoveredKey.noteName;
        }
        this.instrument.noteOn(mapped.hoveredKey.noteName, mapped.hoveredKey.midi, ev.velocity, 'air');
        this.emitSnapshot(true);
      }
    });

    this.gesture.events.on('pinchEnd', (ev) => {
      if (ev.side !== 'Right') return;
      if (this.activeAirNote) {
        const note = this.activeAirNote;
        this.activeAirNote = null;
        this.instrument.noteOff(note);
        this.emitSnapshot(true);
      }
    });

    this.gesture.events.on('sustainChange', (active) => {
      this.instrument.setSustain(active);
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
      this.emitRender();
      this.emitSnapshot(true);
    });

    this.instrument.events.on('noteOff', (ev) => {
      this.recording.captureNoteOff(ev.note, ev.midi);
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
    this.recording.events.on('playingTakeIdChange', () => this.emitSnapshot(true));
    this.recording.events.on('loopChange', () => this.emitSnapshot(true));
    this.recording.events.on('takesChanged', () => this.emitSnapshot(true));
  }

  private playCalibrationCue(note: string, midi: number): void {
    if (!this.audio.isUnlocked()) return;
    this.instrument.noteOn(note, midi, 0.45, 'ui');
    window.setTimeout(() => {
      this.instrument.noteOff(note);
    }, 160);
  }

  attachVideoElement(video: HTMLVideoElement | null): void {
    this.camera.attachVideoElement(video);
  }

  async startStudio(deviceId?: string): Promise<void> {
    await this.audio.unlock();
    const [stream, trackingOk] = await Promise.all([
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
    this.tracking.stopTracking();
    this.camera.stop();
    this.gesture.reset();
    this.activeAirNote = null;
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
    this.activeAirNote = null;
    this.instrument.setSustain(false);
    this.instrument.releaseAll();
    this.recording.stopPlayback();
    this.emitSnapshot(true);
  }

  setMirrored(mirrored: boolean): void {
    this.mirrored = mirrored;
    this.tracking.setMirrored(mirrored);
    this.emitSnapshot(true);
  }

  setShowLandmarks(show: boolean): void {
    this.showLandmarks = show;
    this.emitRender();
    this.emitSnapshot(true);
  }

  setMasterVolume(vol: number): void {
    this.audio.setMasterVolume(vol);
    this.emitSnapshot(true);
  }

  setReverbWet(wet: number): void {
    this.audio.setReverbWet(wet);
    this.emitSnapshot(true);
  }

  setInstrument(instrumentId: InstrumentId): void {
    this.activeAirNote = null;
    this.instrument.setInstrument(instrumentId);
    this.spatial.setInstrument(instrumentId);
    this.emitRender();
    this.emitSnapshot(true);
  }

  async setMetronomeEnabled(enabled: boolean): Promise<void> {
    await this.audio.setMetronomeEnabled(enabled);
    this.emitSnapshot(true);
  }

  setMetronomeBpm(bpm: number): void {
    this.audio.setMetronomeBpm(bpm);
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
    this.emitSnapshot(true);
  }

  setKeyLayout(layout: KeyLayoutId): void {
    this.spatial.setLayout(layout);
    this.emitSnapshot(true);
  }

  setLeftControlMode(mode: LeftHandControlMode): void {
    this.gesture.setLeftControlMode(mode);
    if (mode !== 'octave') {
      this.spatial.setOctaveOffset(0);
    }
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
      showLandmarks: this.showLandmarks,
      trackingStatus: this.tracking.getStatus(),
      trackingError: this.trackingError,
      trackingDelegate: this.tracking.getDelegate(),
      audioUnlocked: this.audio.isUnlocked(),
      masterVolume: this.audio.getMasterVolume(),
      reverbWet: this.audio.getReverbWet(),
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
      keyLayoutId: this.spatial.getLayoutId(),
      keys: this.spatial.getKeys(),
      calibrationBox: this.spatial.getCalibrationBox(),
      calibrationStep: this.spatial.getCalibrationStep(),
      hoveredKeyIndex: this.lastSpatial.hoveredKeyIndex,
      leftHoveredKeyIndex: this.lastLeftSpatial.hoveredKeyIndex,
      hoveredNote: this.lastSpatial.hoveredKey?.noteName ?? null,
      activeNotes: this.instrument.getActiveNotes(),
      isRecording: this.recording.getIsRecording(),
      playingTakeId: this.recording.getPlayingTakeId(),
      loopEnabled: this.recording.isLoopEnabled(),
      takes: this.recording.getTakes(),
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
    this.recording.dispose();
    this.instrument.dispose();
    this.audio.dispose();
    this.tracking.dispose();
    this.camera.dispose();
    this.events.clear();
  }
}

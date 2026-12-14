import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import { TypedEventBus } from './EventBus';
import type {
  HandSide,
  HandTrackingFrame,
  Landmark3D,
  TrackedHand,
  TrackingDelegate,
  TrackingStatus,
} from './types';

export interface HandTrackingEngineEvents {
  status: TrackingStatus;
  delegate: TrackingDelegate;
  frame: HandTrackingFrame;
  error: string;
}

const LOCAL_WASM_PATH = '/mediapipe/wasm';
const MODEL_ASSET_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

export class HandTrackingEngine {
  readonly events = new TypedEventBus<HandTrackingEngineEvents>();

  private landmarker: HandLandmarker | null = null;
  private status: TrackingStatus = 'idle';
  private delegate: TrackingDelegate = 'GPU';
  private running = false;
  private rafId: number | null = null;
  private videoElement: HTMLVideoElement | null = null;
  private mirrored = true;
  private lastVideoTime = -1;
  private fpsSamples: number[] = [];
  private lastFrameTimestamp = 0;

  getStatus(): TrackingStatus {
    return this.status;
  }

  getDelegate(): TrackingDelegate {
    return this.delegate;
  }

  setMirrored(mirrored: boolean): void {
    this.mirrored = mirrored;
  }

  async initialize(): Promise<boolean> {
    if (this.landmarker) {
      this.setStatus('ready');
      return true;
    }

    this.setStatus('loading');
    try {
      const vision = await FilesetResolver.forVisionTasks(LOCAL_WASM_PATH);

      try {
        this.landmarker = await this.createLandmarker(vision, 'GPU');
        this.delegate = 'GPU';
      } catch {
        // Automatic fallback to CPU delegate when WebGL/GPU delegate fails
        this.landmarker = await this.createLandmarker(vision, 'CPU');
        this.delegate = 'CPU';
      }

      this.events.emit('delegate', this.delegate);
      this.setStatus('ready');
      return true;
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to initialize MediaPipe Hand Landmarker.';
      this.setStatus('error');
      this.events.emit('error', message);
      return false;
    }
  }

  private async createLandmarker(
    vision: Awaited<ReturnType<typeof FilesetResolver.forVisionTasks>>,
    delegate: TrackingDelegate,
  ): Promise<HandLandmarker> {
    return HandLandmarker.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath: MODEL_ASSET_URL,
        delegate,
      },
      runningMode: 'VIDEO',
      numHands: 2,
      minHandDetectionConfidence: 0.55,
      minHandPresenceConfidence: 0.55,
      minTrackingConfidence: 0.5,
    });
  }

  startTracking(video: HTMLVideoElement): void {
    this.videoElement = video;
    if (this.running) return;
    this.running = true;
    this.lastVideoTime = -1;
    this.lastFrameTimestamp = performance.now();
    this.fpsSamples = [];
    this.scheduleNextFrame();
  }

  stopTracking(): void {
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.lastVideoTime = -1;
  }

  dispose(): void {
    this.stopTracking();
    if (this.landmarker) {
      this.landmarker.close();
      this.landmarker = null;
    }
    this.events.clear();
  }

  private scheduleNextFrame(): void {
    if (!this.running) return;
    this.rafId = requestAnimationFrame((now) => {
      this.processFrame(now);
      this.scheduleNextFrame();
    });
  }

  private processFrame(now: number): void {
    if (!this.running || !this.landmarker || !this.videoElement) return;
    const video = this.videoElement;
    if (video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
      return;
    }
    if (video.currentTime === this.lastVideoTime) {
      return;
    }
    this.lastVideoTime = video.currentTime;

    const dt = now - this.lastFrameTimestamp;
    this.lastFrameTimestamp = now;
    if (dt > 0 && dt < 1000) {
      this.fpsSamples.push(1000 / dt);
      if (this.fpsSamples.length > 20) this.fpsSamples.shift();
    }
    const fps =
      this.fpsSamples.length > 0
        ? Math.round(this.fpsSamples.reduce((a, b) => a + b, 0) / this.fpsSamples.length)
        : 0;

    try {
      const result = this.landmarker.detectForVideo(video, now);
      const hands: TrackedHand[] = [];

      const count = result.landmarks?.length ?? 0;
      for (let i = 0; i < count; i++) {
        const rawLandmarks = result.landmarks[i];
        const rawWorld = result.worldLandmarks?.[i] ?? rawLandmarks;
        const handednessEntry = result.handednesses?.[i]?.[0];
        const rawCategory = handednessEntry?.categoryName === 'Left' ? 'Left' : 'Right';
        const confidence = handednessEntry?.score ?? 0;

        // For an unmirrored front-camera stream rendered with horizontal mirror:
        // MediaPipe reports 'Left' for the user's physical right hand.
        const side: HandSide = this.mirrored
          ? rawCategory === 'Left'
            ? 'Right'
            : 'Left'
          : rawCategory;

        const landmarks: Landmark3D[] = rawLandmarks.map((lm) => ({
          x: this.mirrored ? 1 - lm.x : lm.x,
          y: lm.y,
          z: lm.z,
        }));

        const worldLandmarks: Landmark3D[] = rawWorld.map((lm) => ({
          x: lm.x,
          y: lm.y,
          z: lm.z,
        }));

        hands.push({
          side,
          confidence,
          landmarks,
          worldLandmarks,
        });
      }

      this.events.emit('frame', {
        timestampMs: now,
        fps,
        delegate: this.delegate,
        hands,
      });
    } catch {
      // Ignore transient frame decode hiccups without stopping the tracking loop
    }
  }

  private setStatus(next: TrackingStatus): void {
    this.status = next;
    this.events.emit('status', next);
  }
}

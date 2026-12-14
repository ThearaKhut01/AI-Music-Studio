import { TypedEventBus } from './EventBus';
import type { CameraDeviceOption, CameraError, CameraStatus } from './types';

export interface CameraEngineEvents {
  status: CameraStatus;
  streamReady: MediaStream;
  error: CameraError;
  devicesChanged: CameraDeviceOption[];
}

export class CameraEngine {
  readonly events = new TypedEventBus<CameraEngineEvents>();

  private stream: MediaStream | null = null;
  private status: CameraStatus = 'idle';
  private activeDeviceId: string | null = null;
  private videoElement: HTMLVideoElement | null = null;
  private deviceChangeListener: (() => void) | null = null;

  constructor() {
    if (typeof navigator !== 'undefined' && navigator.mediaDevices?.addEventListener) {
      this.deviceChangeListener = () => {
        void this.enumerateDevices();
      };
      navigator.mediaDevices.addEventListener('devicechange', this.deviceChangeListener);
    }
  }

  getStatus(): CameraStatus {
    return this.status;
  }

  getActiveDeviceId(): string | null {
    return this.activeDeviceId;
  }

  getVideoElement(): HTMLVideoElement | null {
    return this.videoElement;
  }

  attachVideoElement(video: HTMLVideoElement | null): void {
    this.videoElement = video;
    if (video && this.stream) {
      video.srcObject = this.stream;
      void video.play().catch(() => {
        // Playback might wait for metadata
      });
    }
  }

  async enumerateDevices(): Promise<CameraDeviceOption[]> {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) {
      return [];
    }
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const cameras: CameraDeviceOption[] = devices
        .filter((d) => d.kind === 'videoinput')
        .map((d, idx) => ({
          deviceId: d.deviceId,
          label: d.label || `Camera ${idx + 1}`,
        }));
      this.events.emit('devicesChanged', cameras);
      return cameras;
    } catch {
      return [];
    }
  }

  async start(deviceId?: string): Promise<MediaStream | null> {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      this.setError({
        code: 'UNSUPPORTED',
        message: 'navigator.mediaDevices.getUserMedia is not available in this browser context.',
      });
      return null;
    }

    this.stopStreamOnly();
    this.setStatus('starting');

    const videoConstraints: MediaTrackConstraints = {
      width: { ideal: 1280 },
      height: { ideal: 720 },
      frameRate: { ideal: 30, max: 60 },
      ...(deviceId ? { deviceId: { exact: deviceId } } : { facingMode: 'user' }),
    };

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: videoConstraints,
        audio: false,
      });

      this.stream = stream;
      const track = stream.getVideoTracks()[0];
      this.activeDeviceId = track?.getSettings().deviceId ?? deviceId ?? null;

      if (this.videoElement) {
        const video = this.videoElement;
        video.srcObject = stream;
        video.muted = true;
        video.playsInline = true;
        try {
          await video.play();
        } catch {
          // Retry play once metadata is ready if browser deferred initial play
          video.onloadedmetadata = () => {
            void video.play().catch(() => {});
          };
        }
      }

      this.setStatus('active');
      this.events.emit('streamReady', stream);
      void this.enumerateDevices();
      return stream;
    } catch (err) {
      this.setError(this.classifyError(err));
      return null;
    }
  }

  stop(): void {
    this.stopStreamOnly();
    this.setStatus('idle');
  }

  dispose(): void {
    this.stop();
    if (this.deviceChangeListener && navigator.mediaDevices?.removeEventListener) {
      navigator.mediaDevices.removeEventListener('devicechange', this.deviceChangeListener);
    }
    this.events.clear();
  }

  private stopStreamOnly(): void {
    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        track.stop();
      }
      this.stream = null;
    }
    if (this.videoElement) {
      this.videoElement.srcObject = null;
    }
  }

  private setStatus(next: CameraStatus): void {
    this.status = next;
    this.events.emit('status', next);
  }

  private setError(error: CameraError): void {
    this.status = 'error';
    this.events.emit('status', 'error');
    this.events.emit('error', error);
  }

  private classifyError(err: unknown): CameraError {
    if (err instanceof DOMException) {
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        return { code: 'PERMISSION_DENIED', message: err.message };
      }
      if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
        return { code: 'NOT_FOUND', message: err.message };
      }
      if (err.name === 'NotReadableError' || err.name === 'TrackStartError') {
        return { code: 'DEVICE_BUSY', message: err.message };
      }
    }
    return {
      code: 'UNKNOWN',
      message: err instanceof Error ? err.message : 'Unable to access webcam.',
    };
  }
}

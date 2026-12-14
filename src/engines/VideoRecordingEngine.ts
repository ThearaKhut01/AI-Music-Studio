import { AudioEngine } from './AudioEngine';
import { TypedEventBus } from './EventBus';

export interface VideoRecordingEvents {
  recordingChange: boolean;
  elapsedChange: number;
  error: string;
}

function pickSupportedVideoMime(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return '';
}

export class VideoRecordingEngine {
  readonly events = new TypedEventBus<VideoRecordingEvents>();

  private readonly audio: AudioEngine;
  private videoElement: HTMLVideoElement | null = null;
  private overlayCanvas: HTMLCanvasElement | null = null;
  private mirrored = true;

  private compositeCanvas: HTMLCanvasElement | null = null;
  private compositeCtx: CanvasRenderingContext2D | null = null;
  private mediaRecorder: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private activeMime = '';
  private rafId: number | null = null;
  private timerId: number | null = null;
  private startedAt = 0;
  private isRecording = false;
  private elapsedMs = 0;

  constructor(audio: AudioEngine) {
    this.audio = audio;
  }

  attachSources(video: HTMLVideoElement | null, overlayCanvas: HTMLCanvasElement | null): void {
    this.videoElement = video;
    this.overlayCanvas = overlayCanvas;
  }

  setMirrored(mirrored: boolean): void {
    this.mirrored = mirrored;
  }

  getIsRecording(): boolean {
    return this.isRecording;
  }

  getElapsedMs(): number {
    return this.elapsedMs;
  }

  start(): boolean {
    if (this.isRecording) return true;
    if (typeof MediaRecorder === 'undefined') {
      this.events.emit('error', 'MediaRecorder is not supported in this browser.');
      return false;
    }
    if (!this.videoElement || this.videoElement.readyState < 2) {
      this.events.emit('error', 'Start the camera before recording video.');
      return false;
    }

    const width = this.videoElement.videoWidth || 1280;
    const height = this.videoElement.videoHeight || 720;

    if (!this.compositeCanvas) {
      this.compositeCanvas = document.createElement('canvas');
    }
    this.compositeCanvas.width = width;
    this.compositeCanvas.height = height;
    this.compositeCtx = this.compositeCanvas.getContext('2d');

    if (!this.compositeCtx) {
      this.events.emit('error', 'Could not create 2D canvas context for video recording.');
      return false;
    }

    // Draw initial frame before capturing stream
    this.drawCompositeFrame();

    const canvasStream = this.compositeCanvas.captureStream(30);
    const tracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];

    const audioStream = this.audio.getRecordableStream();
    if (audioStream) {
      tracks.push(...audioStream.getAudioTracks());
    }

    const combinedStream = new MediaStream(tracks);
    this.chunks = [];
    this.activeMime = pickSupportedVideoMime();

    try {
      this.mediaRecorder = this.activeMime
        ? new MediaRecorder(combinedStream, {
            mimeType: this.activeMime,
            videoBitsPerSecond: 3_500_000,
          })
        : new MediaRecorder(combinedStream);
    } catch (err) {
      this.events.emit(
        'error',
        err instanceof Error ? err.message : 'Unable to start video recorder.',
      );
      return false;
    }

    this.mediaRecorder.ondataavailable = (ev) => {
      if (ev.data.size > 0) this.chunks.push(ev.data);
    };

    this.mediaRecorder.onstop = () => {
      const blob = new Blob(this.chunks, { type: this.activeMime || 'video/webm' });
      this.chunks = [];
      if (blob.size > 0) {
        this.downloadVideo(blob);
      }
      for (const t of canvasStream.getTracks()) {
        t.stop();
      }
    };

    this.startedAt = performance.now();
    this.elapsedMs = 0;
    this.isRecording = true;
    this.mediaRecorder.start(250);

    this.events.emit('recordingChange', true);
    this.events.emit('elapsedChange', 0);

    this.scheduleDraw();
    this.timerId = window.setInterval(() => {
      this.elapsedMs = Math.max(0, Math.round(performance.now() - this.startedAt));
      this.events.emit('elapsedChange', this.elapsedMs);
    }, 250);

    return true;
  }

  stop(): void {
    if (!this.isRecording) return;
    this.isRecording = false;
    this.elapsedMs = 0;

    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }

    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      try {
        this.mediaRecorder.stop();
      } catch {
        // ignore
      }
    }
    this.mediaRecorder = null;

    this.events.emit('recordingChange', false);
    this.events.emit('elapsedChange', 0);
  }

  dispose(): void {
    this.stop();
    this.videoElement = null;
    this.overlayCanvas = null;
    this.compositeCanvas = null;
    this.compositeCtx = null;
    this.events.clear();
  }

  private scheduleDraw(): void {
    if (!this.isRecording) return;
    this.rafId = requestAnimationFrame(() => {
      this.drawCompositeFrame();
      this.scheduleDraw();
    });
  }

  private drawCompositeFrame(): void {
    const ctx = this.compositeCtx;
    const canvas = this.compositeCanvas;
    const video = this.videoElement;
    if (!ctx || !canvas || !video) return;

    const w = canvas.width;
    const h = canvas.height;

    ctx.save();
    ctx.fillStyle = '#09090b';
    ctx.fillRect(0, 0, w, h);

    if (video.readyState >= 2) {
      if (this.mirrored) {
        ctx.translate(w, 0);
        ctx.scale(-1, 1);
      }
      ctx.drawImage(video, 0, 0, w, h);
    }
    ctx.restore();

    if (this.overlayCanvas && this.overlayCanvas.width > 0 && this.overlayCanvas.height > 0) {
      ctx.drawImage(this.overlayCanvas, 0, 0, w, h);
    }
  }

  private downloadVideo(blob: Blob): void {
    if (typeof document === 'undefined') return;
    const ts = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ai-hand-music-studio-${ts}.webm`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }
}

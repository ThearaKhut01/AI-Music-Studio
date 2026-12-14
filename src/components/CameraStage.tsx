import * as React from 'react';
import {
  AlertTriangle,
  Camera,
  Crosshair,
  Hand,
  Loader2,
  Maximize2,
  Minimize2,
  Play,
  RotateCcw,
} from 'lucide-react';
import {
  computeAirQuickSlots,
  type LiveRenderPayload,
  type StudioController,
  type StudioSnapshot,
} from '@/controllers/StudioController';
import type { TrackedHand } from '@/engines/types';
import type { TranslationDictionary } from '@/i18n/translations';
import { Badge } from './ui/badge';
import { Button } from './ui/button';

const HAND_CONNECTIONS: ReadonlyArray<[number, number]> = [
  [0, 1], [1, 2], [2, 3], [3, 4],       // Thumb
  [0, 5], [5, 6], [6, 7], [7, 8],       // Index
  [5, 9], [9, 10], [10, 11], [11, 12],  // Middle
  [9, 13], [13, 14], [14, 15], [15, 16], // Ring
  [13, 17], [17, 18], [18, 19], [19, 20], // Pinky
  [0, 17],
];

interface VideoRect {
  offsetX: number;
  offsetY: number;
  width: number;
  height: number;
}

function computeContainedVideoRect(
  containerW: number,
  containerH: number,
  videoW: number,
  videoH: number,
): VideoRect {
  if (videoW <= 0 || videoH <= 0 || containerW <= 0 || containerH <= 0) {
    return { offsetX: 0, offsetY: 0, width: containerW, height: containerH };
  }
  const containerAspect = containerW / containerH;
  const videoAspect = videoW / videoH;
  if (videoAspect > containerAspect) {
    const width = containerW;
    const height = containerW / videoAspect;
    return { offsetX: 0, offsetY: (containerH - height) / 2, width, height };
  }
  const height = containerH;
  const width = containerH * videoAspect;
  return { offsetX: (containerW - width) / 2, offsetY: 0, width, height };
}

function drawOverlay(
  ctx: CanvasRenderingContext2D,
  canvasW: number,
  canvasH: number,
  video: HTMLVideoElement | null,
  payload: LiveRenderPayload,
): void {
  ctx.clearRect(0, 0, canvasW, canvasH);

  const rect = computeContainedVideoRect(
    canvasW,
    canvasH,
    video?.videoWidth ?? 1280,
    video?.videoHeight ?? 720,
  );

  const toX = (nx: number) => rect.offsetX + nx * rect.width;
  const toY = (ny: number) => rect.offsetY + ny * rect.height;

  // 1. Calibrated Virtual Playing Area & Piano Key Lanes
  const box = payload.calibrationBox;
  const bx = toX(box.left);
  const by = toY(box.top);
  const bw = (box.right - box.left) * rect.width;
  const bh = (box.bottom - box.top) * rect.height;

  ctx.save();
  ctx.fillStyle = 'rgba(9, 9, 11, 0.28)';
  ctx.fillRect(bx, by, bw, bh);

  const activeSet = new Set(payload.activeNotes);
  const hoveredIdx = payload.spatial.hoveredKeyIndex;
  const leftHoveredIdx = payload.leftSpatial.hoveredKeyIndex;
  const isDrums = payload.instrumentId === 'air-drums';

  for (const key of payload.keys) {
    const kx = bx + key.leftNorm * bw;
    const kw = (key.rightNorm - key.leftNorm) * bw;
    const ky = by + key.topNorm * bh;
    const kh = (key.bottomNorm - key.topNorm) * bh;
    const isActive = activeSet.has(key.noteName);
    const isRightHovered = hoveredIdx === key.index;
    const isLeftHovered = isDrums && leftHoveredIdx === key.index;

    if (isActive) {
      const grad = ctx.createLinearGradient(kx, ky, kx, ky + kh);
      grad.addColorStop(0, isDrums ? 'rgba(244, 63, 94, 0.62)' : 'rgba(16, 185, 129, 0.58)');
      grad.addColorStop(1, isDrums ? 'rgba(251, 146, 60, 0.28)' : 'rgba(6, 182, 212, 0.25)');
      ctx.fillStyle = grad;
      ctx.fillRect(kx + 2, ky + 2, Math.max(1, kw - 4), Math.max(1, kh - 4));
    } else if (isRightHovered) {
      ctx.fillStyle = 'rgba(34, 211, 238, 0.22)';
      ctx.fillRect(kx + 2, ky + 2, Math.max(1, kw - 4), Math.max(1, kh - 4));
    } else if (isLeftHovered) {
      ctx.fillStyle = 'rgba(251, 191, 36, 0.22)';
      ctx.fillRect(kx + 2, ky + 2, Math.max(1, kw - 4), Math.max(1, kh - 4));
    }

    // Lane / pad divider
    ctx.strokeStyle = isActive
      ? isDrums
        ? 'rgba(251, 113, 133, 0.92)'
        : 'rgba(52, 211, 153, 0.85)'
      : isRightHovered
        ? 'rgba(34, 211, 238, 0.78)'
        : isLeftHovered
          ? 'rgba(251, 191, 36, 0.78)'
          : 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = isActive || isRightHovered || isLeftHovered ? 1.8 : 1;
    ctx.strokeRect(kx + 0.5, ky + 0.5, Math.max(1, kw - 1), Math.max(1, kh - 1));

    // Label
    const fontSize = isDrums
      ? Math.max(11, Math.min(16, kw * 0.14))
      : Math.max(10, Math.min(13, kw * 0.34));
    ctx.font = `${isActive ? '700' : '600'} ${fontSize}px "JetBrains Mono", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = isDrums ? 'middle' : 'bottom';
    ctx.fillStyle = isActive
      ? '#ffffff'
      : isRightHovered
        ? '#cffafe'
        : isLeftHovered
          ? '#fef3c7'
          : 'rgba(244, 244, 245, 0.78)';
    ctx.fillText(
      isDrums ? key.label : key.noteName,
      kx + kw / 2,
      isDrums ? ky + kh / 2 : ky + kh - 8,
    );
  }

  // Outer calibrated frame border
  ctx.strokeStyle =
    payload.calibrationStep !== 'idle' ? 'rgba(251, 191, 36, 0.9)' : 'rgba(16, 185, 129, 0.72)';
  ctx.lineWidth = 2;
  ctx.strokeRect(bx, by, bw, bh);

  // Corner ticks
  const tick = 12;
  ctx.strokeStyle =
    payload.calibrationStep !== 'idle' ? '#fbbf24' : '#34d399';
  ctx.lineWidth = 3;
  ctx.beginPath();
  // TL
  ctx.moveTo(bx, by + tick); ctx.lineTo(bx, by); ctx.lineTo(bx + tick, by);
  // TR
  ctx.moveTo(bx + bw - tick, by); ctx.lineTo(bx + bw, by); ctx.lineTo(bx + bw, by + tick);
  // BL
  ctx.moveTo(bx, by + bh - tick); ctx.lineTo(bx, by + bh); ctx.lineTo(bx + tick, by + bh);
  // BR
  ctx.moveTo(bx + bw - tick, by + bh); ctx.lineTo(bx + bw, by + bh); ctx.lineTo(bx + bw, by + bh - tick);
  ctx.stroke();
  ctx.restore();

  // 1b. Hands-Free Air Quick-Bar above the playing zone
  if (payload.airQuickBar && payload.calibrationStep === 'idle') {
    const slots = computeAirQuickSlots(box);
    ctx.save();
    for (const slot of slots) {
      const sx = toX(slot.left) + 2;
      const sy = toY(slot.top);
      const sw = Math.max(4, (slot.right - slot.left) * rect.width - 4);
      const sh = Math.max(18, (slot.bottom - slot.top) * rect.height);
      const isSelected =
        slot.id === 'chord-toggle' ? payload.chordMode : payload.instrumentId === slot.id;
      const isHovered = payload.hoveredQuickAction === slot.id;

      ctx.fillStyle = isHovered
        ? 'rgba(34, 211, 238, 0.34)'
        : isSelected
          ? 'rgba(16, 185, 129, 0.30)'
          : 'rgba(9, 9, 11, 0.48)';
      ctx.strokeStyle = isHovered
        ? 'rgba(34, 211, 238, 0.95)'
        : isSelected
          ? 'rgba(52, 211, 153, 0.85)'
          : 'rgba(255, 255, 255, 0.16)';
      ctx.lineWidth = isHovered || isSelected ? 1.6 : 1;

      ctx.beginPath();
      ctx.roundRect(sx, sy, sw, sh, 6);
      ctx.fill();
      ctx.stroke();

      ctx.font = `${isSelected || isHovered ? '700' : '600'} ${Math.max(9, Math.min(12, sw * 0.15))}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = isHovered ? '#ecfeff' : isSelected ? '#a7f3d0' : 'rgba(228, 228, 231, 0.8)';
      ctx.fillText(slot.label, sx + sw / 2, sy + sh / 2);
    }
    ctx.restore();
  }

  // 2. Calibration pending point visual
  if (payload.calibrationStep !== 'idle' && payload.pendingTopLeft) {
    const px = toX(payload.pendingTopLeft.x);
    const py = toY(payload.pendingTopLeft.y);
    ctx.save();
    ctx.strokeStyle = '#fbbf24';
    ctx.fillStyle = 'rgba(251, 191, 36, 0.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(px, py, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // 3. Hand Landmarks & Skeleton
  if (payload.showLandmarks && payload.trackingFrame) {
    for (const hand of payload.trackingFrame.hands) {
      drawHand(ctx, hand, toX, toY);
    }
  }

  // 4. Right-hand pinch reticle
  const right = payload.gestureFrame?.right;
  if (right?.detected && right.indexTip) {
    const ix = toX(right.indexTip.x);
    const iy = toY(right.indexTip.y);

    if (right.thumbTip) {
      const tx = toX(right.thumbTip.x);
      const ty = toY(right.thumbTip.y);
      ctx.save();
      ctx.strokeStyle = right.isPinching ? '#10b981' : 'rgba(34, 211, 238, 0.75)';
      ctx.lineWidth = right.isPinching ? 3 : 1.75;
      ctx.setLineDash(right.isPinching ? [] : [4, 4]);
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(ix, iy);
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    const radius = right.isPinching ? 16 : 11;
    ctx.beginPath();
    ctx.arc(ix, iy, radius, 0, Math.PI * 2);
    ctx.fillStyle = right.isPinching ? 'rgba(16, 185, 129, 0.42)' : 'rgba(34, 211, 238, 0.22)';
    ctx.fill();
    ctx.lineWidth = right.isPinching ? 3 : 2;
    ctx.strokeStyle = right.isPinching ? '#34d399' : '#22d3ee';
    ctx.stroke();

    // Inner precision dot
    ctx.beginPath();
    ctx.arc(ix, iy, 3.5, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.restore();
  }

  // 5. Left-hand reticle in Air Drums mode
  const left = payload.gestureFrame?.left;
  if (isDrums && left?.detected && left.indexTip) {
    const lx = toX(left.indexTip.x);
    const ly = toY(left.indexTip.y);
    ctx.save();
    ctx.beginPath();
    ctx.arc(lx, ly, left.isPinching ? 16 : 11, 0, Math.PI * 2);
    ctx.fillStyle = left.isPinching ? 'rgba(251, 191, 36, 0.45)' : 'rgba(251, 191, 36, 0.2)';
    ctx.fill();
    ctx.lineWidth = left.isPinching ? 3 : 2;
    ctx.strokeStyle = '#fbbf24';
    ctx.stroke();
    ctx.restore();
  }
}

function drawHand(
  ctx: CanvasRenderingContext2D,
  hand: TrackedHand,
  toX: (nx: number) => number,
  toY: (ny: number) => number,
): void {
  const isRight = hand.side === 'Right';
  const strokeColor = isRight ? 'rgba(52, 211, 153, 0.82)' : 'rgba(251, 191, 36, 0.82)';
  const jointColor = isRight ? '#a7f3d0' : '#fde68a';

  ctx.save();
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';

  for (const [aIdx, bIdx] of HAND_CONNECTIONS) {
    const a = hand.landmarks[aIdx];
    const b = hand.landmarks[bIdx];
    if (!a || !b) continue;
    ctx.beginPath();
    ctx.moveTo(toX(a.x), toY(a.y));
    ctx.lineTo(toX(b.x), toY(b.y));
    ctx.stroke();
  }

  for (let i = 0; i < hand.landmarks.length; i++) {
    const lm = hand.landmarks[i];
    const isTip = i === 4 || i === 8 || i === 12 || i === 16 || i === 20;
    ctx.beginPath();
    ctx.arc(toX(lm.x), toY(lm.y), isTip ? 4.2 : 2.6, 0, Math.PI * 2);
    ctx.fillStyle = isTip ? '#ffffff' : jointColor;
    ctx.fill();
  }

  // Hand side tag near wrist
  const wrist = hand.landmarks[0];
  if (wrist) {
    const wx = toX(wrist.x);
    const wy = toY(wrist.y) + 18;
    ctx.font = '600 11px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = isRight ? '#34d399' : '#fbbf24';
    ctx.fillText(isRight ? 'R' : 'L', wx, wy);
  }

  ctx.restore();
}

interface CameraStageProps {
  controller: StudioController;
  snapshot: StudioSnapshot;
  t: TranslationDictionary;
}

export function CameraStage({ controller, snapshot, t }: CameraStageProps) {
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const videoRef = React.useRef<HTMLVideoElement | null>(null);
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const [isFullscreen, setIsFullscreen] = React.useState(false);

  React.useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(document.fullscreenElement === containerRef.current);
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = React.useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    if (document.fullscreenElement === el) {
      void document.exitFullscreen?.();
    } else {
      void el.requestFullscreen?.();
    }
  }, []);

  React.useEffect(() => {
    controller.attachVideoElement(videoRef.current, canvasRef.current);
    return () => {
      controller.attachVideoElement(null, null);
    };
  }, [controller]);

  React.useEffect(() => {
    const syncCanvasSize = () => {
      const container = containerRef.current;
      const canvas = canvasRef.current;
      if (!container || !canvas) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = container.getBoundingClientRect();
      canvas.width = Math.max(1, Math.round(rect.width * dpr));
      canvas.height = Math.max(1, Math.round(rect.height * dpr));
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    };

    syncCanvasSize();
    const observer = new ResizeObserver(syncCanvasSize);
    if (containerRef.current) observer.observe(containerRef.current);

    const unsubscribe = controller.events.on('render', (payload) => {
      const canvas = canvasRef.current;
      const container = containerRef.current;
      if (!canvas || !container) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const rect = container.getBoundingClientRect();
      drawOverlay(ctx, rect.width, rect.height, videoRef.current, payload);
    });

    return () => {
      unsubscribe();
      observer.disconnect();
    };
  }, [controller]);

  const errorMessage = React.useMemo(() => {
    if (!snapshot.cameraError) return null;
    switch (snapshot.cameraError.code) {
      case 'PERMISSION_DENIED':
        return t.cameraPermissionDenied;
      case 'NOT_FOUND':
        return t.cameraNotFound;
      case 'DEVICE_BUSY':
        return t.cameraBusy;
      case 'UNSUPPORTED':
        return t.cameraUnsupported;
      default:
        return snapshot.cameraError.message;
    }
  }, [snapshot.cameraError, t]);

  return (
    <div
      ref={containerRef}
      className="relative aspect-video w-full overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950 shadow-2xl shadow-black/50"
    >
      {/* Live Webcam Video */}
      <video
        ref={videoRef}
        playsInline
        muted
        className={`h-full w-full object-contain transition-opacity duration-300 ${
          snapshot.cameraStatus === 'active' ? 'opacity-100' : 'opacity-0'
        } ${snapshot.mirrored ? '-scale-x-100' : ''}`}
      />

      {/* High-DPI Spatial Overlay Canvas */}
      <canvas
        ref={canvasRef}
        className="pointer-events-none absolute inset-0 h-full w-full"
      />

      {/* Top HUD Badges */}
      <div className="pointer-events-none absolute top-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={snapshot.cameraStatus === 'active' ? 'success' : 'default'}>
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                snapshot.cameraStatus === 'active' ? 'bg-emerald-400 animate-pulse' : 'bg-zinc-500'
              }`}
            />
            {snapshot.cameraStatus === 'active'
              ? t.cameraActive
              : snapshot.cameraStatus === 'starting'
                ? t.cameraStarting
                : t.cameraOffline}
          </Badge>

          {snapshot.trackingStatus === 'loading' && (
            <Badge variant="warning">
              <Loader2 className="h-3 w-3 animate-spin" />
              {t.trackingLoading}
            </Badge>
          )}

          {snapshot.trackingStatus === 'ready' && snapshot.cameraStatus === 'active' && (
            <Badge variant="info">
              <Hand className="h-3 w-3" />
              {t.trackingReady} •{' '}
              {snapshot.trackingDelegate === 'GPU' ? t.delegateGpu : t.delegateCpu}
            </Badge>
          )}

          {snapshot.trackingStatus === 'error' && (
            <Badge variant="danger">{t.trackingError}</Badge>
          )}
        </div>

        {snapshot.cameraStatus === 'active' && (
          <div className="pointer-events-auto flex items-center gap-2 font-mono text-xs">
            <Badge variant="default">
              {t.handsDetected}: {snapshot.handsCount}/2
            </Badge>
            <Badge variant="default">
              {snapshot.fps} {t.fpsLabel}
            </Badge>
            <button
              type="button"
              onClick={toggleFullscreen}
              title={isFullscreen ? t.fullscreenExit : t.fullscreenEnter}
              className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-zinc-700 bg-zinc-900/85 text-zinc-200 hover:border-emerald-500/60 hover:text-emerald-300 cursor-pointer"
            >
              {isFullscreen ? (
                <Minimize2 className="h-3.5 w-3.5" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        )}
      </div>

      {/* Guided Calibration Banner */}
      {snapshot.calibrationStep !== 'idle' && (
        <div className="absolute bottom-4 left-4 right-4 z-20 flex flex-col gap-3 rounded-xl border border-amber-400/50 bg-zinc-950/90 p-4 backdrop-blur-md sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <Crosshair className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-amber-300">
                {t.calibratingTitle} ({snapshot.calibrationStep === 'top-left' ? '1/2' : '2/2'})
              </p>
              <p className="mt-0.5 text-sm text-zinc-100">
                {snapshot.calibrationStep === 'top-left' ? t.calibrateStep1 : t.calibrateStep2}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Button
              size="sm"
              onClick={() => controller.captureCalibrationManual()}
              disabled={!snapshot.rightDetected}
            >
              {t.calibrateCapture}
            </Button>
            <Button size="sm" variant="outline" onClick={() => controller.cancelCalibration()}>
              {t.calibrateCancel}
            </Button>
          </div>
        </div>
      )}

      {/* Idle Launch Overlay (No placeholder camera preview) */}
      {snapshot.cameraStatus === 'idle' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-zinc-950/95 p-6 text-center">
          <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-400 shadow-lg shadow-emerald-500/10">
            <Camera className="h-8 w-8" />
          </div>
          <h2 className="text-xl font-semibold text-zinc-100">
            {snapshot.instrumentId === 'air-synth'
              ? t.instrumentAirSynth
              : snapshot.instrumentId === 'air-drums'
                ? t.instrumentAirDrums
                : snapshot.instrumentId === 'air-bass'
                  ? t.instrumentAirBass
                  : t.instrumentAirPiano}
          </h2>
          <p className="mt-2 max-w-md text-sm text-zinc-400">
            {snapshot.instrumentId === 'air-drums' ? t.drumsTwoHandHint : t.airPlayingHint}
          </p>
          <Button
            size="lg"
            className="mt-6"
            onClick={() => void controller.startStudio()}
          >
            <Play className="h-4 w-4 fill-current" />
            {t.startStudio}
          </Button>
        </div>
      )}

      {/* Starting Spinner */}
      {snapshot.cameraStatus === 'starting' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-zinc-950/90 p-6 text-center">
          <Loader2 className="h-9 w-9 animate-spin text-emerald-400" />
          <p className="mt-3 text-sm font-medium text-zinc-200">{t.cameraStarting}</p>
        </div>
      )}

      {/* Camera Error Overlay */}
      {snapshot.cameraStatus === 'error' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-zinc-950/95 p-6 text-center">
          <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-rose-500/30 bg-rose-500/10 text-rose-400">
            <AlertTriangle className="h-7 w-7" />
          </div>
          <p className="max-w-md text-sm text-zinc-200">{errorMessage}</p>
          <Button
            variant="outline"
            className="mt-5"
            onClick={() => void controller.startStudio()}
          >
            <RotateCcw className="h-4 w-4" />
            {t.retryCamera}
          </Button>
        </div>
      )}

      {/* MediaPipe Tracking Error Banner */}
      {snapshot.trackingError && snapshot.cameraStatus === 'active' && (
        <div className="absolute bottom-3 left-3 right-3 rounded-lg border border-rose-500/40 bg-rose-950/90 px-3 py-2 text-xs text-rose-200">
          {snapshot.trackingError}
        </div>
      )}
    </div>
  );
}

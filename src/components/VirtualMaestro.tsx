import * as React from 'react';
import {
  AlertTriangle,
  Camera,
  Compass,
  Gauge,
  Hand,
  Loader2,
  Music,
  Play,
  PowerOff,
  RotateCcw,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { CameraEngine } from '@/engines/CameraEngine';
import { HandTrackingEngine } from '@/engines/HandTrackingEngine';
import type { CameraError, CameraStatus, TrackingDelegate, TrackingStatus } from '@/engines/types';
import {
  MaestroKinematicsEngine,
  type DynamicMarking,
  type MaestroKinematicsState,
} from '@/maestro/MaestroKinematicsEngine';
import {
  OrchestraEngine,
  type MaestroModeId,
  type OrchestraPlaybackState,
} from '@/maestro/OrchestraEngine';
import { CLASSICAL_SCORES, type OrchestraSection } from '@/maestro/scores';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';

function drawGuidePattern(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  beatsPerBar: 4 | 3,
  currentBeat: number,
): void {
  const cx = w * 0.62;
  const cy = h * 0.48;
  const rx = Math.min(w, h) * 0.22;
  const ry = Math.min(w, h) * 0.23;

  // Classic conducting beat points:
  // 4/4 Cross: 1 (down), 2 (left/in), 3 (right/out), 4 (up)
  // 3/4 Triangle: 1 (down), 2 (right/out), 3 (up)
  const points =
    beatsPerBar === 4
      ? [
          { beat: 1, x: cx, y: cy + ry, label: '1' },
          { beat: 2, x: cx - rx, y: cy + ry * 0.12, label: '2' },
          { beat: 3, x: cx + rx, y: cy + ry * 0.12, label: '3' },
          { beat: 4, x: cx, y: cy - ry, label: '4' },
        ]
      : [
          { beat: 1, x: cx, y: cy + ry, label: '1' },
          { beat: 2, x: cx + rx, y: cy + ry * 0.25, label: '2' },
          { beat: 3, x: cx, y: cy - ry, label: '3' },
        ];

  ctx.save();
  // Connecting guide path
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.28)';
  ctx.lineWidth = 2.5;
  ctx.setLineDash([8, 8]);
  ctx.beginPath();
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  }
  ctx.closePath();
  ctx.stroke();
  ctx.setLineDash([]);

  // Beat nodes
  for (const p of points) {
    const active = p.beat === currentBeat;
    ctx.beginPath();
    ctx.arc(p.x, p.y, active ? 18 : 13, 0, Math.PI * 2);
    ctx.fillStyle = active ? 'rgba(251, 191, 36, 0.38)' : 'rgba(24, 24, 27, 0.6)';
    ctx.fill();
    ctx.lineWidth = active ? 2.5 : 1.5;
    ctx.strokeStyle = active ? '#fbbf24' : 'rgba(251, 191, 36, 0.45)';
    ctx.stroke();

    ctx.font = `${active ? '700' : '600'} 13px "JetBrains Mono", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = active ? '#fef3c7' : 'rgba(254, 243, 199, 0.72)';
    ctx.fillText(p.label, p.x, p.y);
  }

  ctx.font = '600 11px "JetBrains Mono", monospace';
  ctx.fillStyle = 'rgba(251, 191, 36, 0.65)';
  ctx.textAlign = 'center';
  ctx.fillText(
    beatsPerBar === 4 ? '4/4 CONDUCTING PATTERN' : '3/4 WALTZ PATTERN',
    cx,
    cy - ry - 26,
  );
  ctx.restore();
}

function drawMaestroCanvas(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  kinematics: MaestroKinematicsState | null,
  playback: OrchestraPlaybackState,
  showGuide: boolean,
): void {
  ctx.clearRect(0, 0, w, h);

  // Subtle dark concert-hall edge vignette
  const vignette = ctx.createRadialGradient(w / 2, h / 2, w * 0.22, w / 2, h / 2, w * 0.72);
  vignette.addColorStop(0, 'rgba(9, 9, 11, 0.04)');
  vignette.addColorStop(1, 'rgba(9, 9, 11, 0.62)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, w, h);

  if (showGuide) {
    drawGuidePattern(ctx, w, h, playback.beatsPerBar, playback.currentBeatInBar);
  }

  if (!kinematics) return;

  // 1. Fading Golden Baton Light Trail
  const trail = kinematics.trail;
  if (trail.length > 1) {
    const newest = trail[trail.length - 1].timestampMs;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (let i = 1; i < trail.length; i++) {
      const prev = trail[i - 1];
      const curr = trail[i];
      const ageRatio = Math.max(0, 1 - (newest - curr.timestampMs) / 750);
      ctx.strokeStyle = `rgba(251, 191, 36, ${(ageRatio * 0.85).toFixed(3)})`;
      ctx.lineWidth = 2 + ageRatio * 6;
      ctx.beginPath();
      ctx.moveTo(prev.x * w, prev.y * h);
      ctx.lineTo(curr.x * w, curr.y * h);
      ctx.stroke();

      if (curr.isIctus) {
        ctx.beginPath();
        ctx.arc(curr.x * w, curr.y * h, 14 * ageRatio + 4, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(254, 240, 138, ${(ageRatio * 0.9).toFixed(3)})`;
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // 2. Virtual Conductor's Baton (extending from right index finger)
  if (kinematics.batonBase && kinematics.batonTip) {
    const bx = kinematics.batonBase.x * w;
    const by = kinematics.batonBase.y * h;
    const tx = kinematics.batonTip.x * w;
    const ty = kinematics.batonTip.y * h;

    ctx.save();
    ctx.shadowColor = '#fbbf24';
    ctx.shadowBlur = 16;

    // Baton shaft
    const shaftGrad = ctx.createLinearGradient(bx, by, tx, ty);
    shaftGrad.addColorStop(0, '#d97706');
    shaftGrad.addColorStop(0.3, '#fef3c7');
    shaftGrad.addColorStop(1, '#ffffff');
    ctx.strokeStyle = shaftGrad;
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.lineTo(tx, ty);
    ctx.stroke();

    // Glowing baton tip orb
    ctx.beginPath();
    ctx.arc(tx, ty, 6.5, 0, Math.PI * 2);
    ctx.fillStyle = '#fef08a';
    ctx.fill();
    ctx.restore();
  }

  // 3. Left-Hand Volume / Expression Halo
  if (kinematics.leftCenter) {
    const lx = kinematics.leftCenter.x * w;
    const ly = kinematics.leftCenter.y * h;
    const radius = 16 + kinematics.dynamicsNormalized * 24;

    ctx.save();
    ctx.beginPath();
    ctx.arc(lx, ly, radius, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(34, 211, 238, ${(0.12 + kinematics.dynamicsNormalized * 0.26).toFixed(2)})`;
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = '#22d3ee';
    ctx.stroke();

    ctx.font = 'italic 700 16px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ecfeff';
    ctx.fillText(kinematics.dynamicMarking, lx, ly);
    ctx.restore();
  }
}

interface MaestroRuntime {
  camera: CameraEngine;
  tracking: HandTrackingEngine;
  kinematics: MaestroKinematicsEngine;
  orchestra: OrchestraEngine;
}

const SECTION_META: Array<{
  id: OrchestraSection;
  name: string;
  role: string;
  colorClass: string;
  glowRgb: string;
}> = [
  {
    id: 'strings',
    name: 'Strings',
    role: 'Violins • Violas • Cellos',
    colorClass: 'text-amber-300',
    glowRgb: '245, 158, 11',
  },
  {
    id: 'woodwinds',
    name: 'Woodwinds',
    role: 'Flutes • Oboes • Clarinets',
    colorClass: 'text-cyan-300',
    glowRgb: '34, 211, 238',
  },
  {
    id: 'brass',
    name: 'Brass',
    role: 'French Horns • Trumpets',
    colorClass: 'text-rose-300',
    glowRgb: '244, 63, 94',
  },
  {
    id: 'timpani',
    name: 'Timpani',
    role: 'Concert Kettledrums',
    colorClass: 'text-violet-300',
    glowRgb: '168, 85, 247',
  },
];

export function VirtualMaestro() {
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const videoRef = React.useRef<HTMLVideoElement | null>(null);
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const runtimeRef = React.useRef<MaestroRuntime | null>(null);
  const showGuideRef = React.useRef(true);

  const [cameraStatus, setCameraStatus] = React.useState<CameraStatus>('idle');
  const [cameraError, setCameraError] = React.useState<CameraError | null>(null);
  const [trackingStatus, setTrackingStatus] = React.useState<TrackingStatus>('idle');
  const [delegate, setDelegate] = React.useState<TrackingDelegate>('GPU');
  const [fps, setFps] = React.useState(0);

  const [scoreId, setScoreId] = React.useState<MaestroModeId>(CLASSICAL_SCORES[0].id);
  const [showGuide, setShowGuide] = React.useState(true);
  const [swapHands, setSwapHands] = React.useState(false);

  const [bpm, setBpm] = React.useState(CLASSICAL_SCORES[0].baseBpm);
  const [isConducting, setIsConducting] = React.useState(false);
  const [rightDetected, setRightDetected] = React.useState(false);
  const [leftDetected, setLeftDetected] = React.useState(false);
  const [dynamics, setDynamics] = React.useState(0.62);
  const [dynamicMarking, setDynamicMarking] = React.useState<DynamicMarking>('mf');
  const [playbackState, setPlaybackState] = React.useState<OrchestraPlaybackState>(() => ({
    scoreId: CLASSICAL_SCORES[0].id,
    isPlaying: false,
    bpm: CLASSICAL_SCORES[0].baseBpm,
    currentBeatInBar: 1,
    beatsPerBar: CLASSICAL_SCORES[0].beatsPerBar,
    stepIndex: 0,
    totalSteps: CLASSICAL_SCORES[0].steps.length,
    sectionLevels: { strings: 0, woodwinds: 0, brass: 0, timpani: 0 },
  }));

  React.useEffect(() => {
    showGuideRef.current = showGuide;
  }, [showGuide]);

  // StrictMode-safe engine lifecycle
  React.useEffect(() => {
    const camera = new CameraEngine();
    const tracking = new HandTrackingEngine();
    const kinematics = new MaestroKinematicsEngine();
    const orchestra = new OrchestraEngine();
    const rt: MaestroRuntime = { camera, tracking, kinematics, orchestra };
    runtimeRef.current = rt;

    if (videoRef.current) {
      camera.attachVideoElement(videoRef.current);
    }

    const syncCanvasSize = () => {
      const container = containerRef.current;
      const canvas = canvasRef.current;
      if (!container || !canvas) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = container.getBoundingClientRect();
      canvas.width = Math.max(1, Math.round(rect.width * dpr));
      canvas.height = Math.max(1, Math.round(rect.height * dpr));
      const ctx = canvas.getContext('2d');
      if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    syncCanvasSize();
    const ro = new ResizeObserver(syncCanvasSize);
    if (containerRef.current) ro.observe(containerRef.current);

    let lastUiSync = 0;

    camera.events.on('status', (s) => {
      setCameraStatus(s);
      if (s === 'active') setCameraError(null);
    });
    camera.events.on('error', (err) => setCameraError(err));
    camera.events.on('streamReady', () => {
      if (videoRef.current && tracking.getStatus() === 'ready') {
        tracking.startTracking(videoRef.current);
      }
    });

    tracking.events.on('status', (s) => {
      setTrackingStatus(s);
      if (s === 'ready' && videoRef.current && camera.getStatus() === 'active') {
        tracking.startTracking(videoRef.current);
      }
    });
    tracking.events.on('delegate', (d) => setDelegate(d));

    tracking.events.on('frame', (frame) => {
      const state = kinematics.processFrame(frame);
      orchestra.updateConducting(
        state.bpm,
        state.dynamicsNormalized,
        state.isConducting,
        state.batonTip,
        state.ictusTriggered,
      );
      const pb = orchestra.getState();

      // Render baton & guide pattern at full camera frame rate
      const canvas = canvasRef.current;
      const container = containerRef.current;
      if (canvas && container) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const rect = container.getBoundingClientRect();
          drawMaestroCanvas(ctx, rect.width, rect.height, state, pb, showGuideRef.current);
        }
      }

      // Throttle React HUD updates to ~15Hz
      const now = performance.now();
      if (now - lastUiSync >= 65) {
        lastUiSync = now;
        setFps(frame.fps);
        setBpm(state.bpm);
        setIsConducting(state.isConducting);
        setRightDetected(state.rightDetected);
        setLeftDetected(state.leftDetected);
        setDynamics(state.dynamicsNormalized);
        setDynamicMarking(state.dynamicMarking);
        setPlaybackState(pb);
      }
    });

    const onVisibility = () => {
      if (document.hidden) {
        orchestra.updateConducting(kinematics.processFrame({
          timestampMs: performance.now(),
          fps: 0,
          delegate: tracking.getDelegate(),
          hands: [],
        }).bpm, 0, false);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      ro.disconnect();
      orchestra.dispose();
      tracking.dispose();
      camera.dispose();
      runtimeRef.current = null;
    };
  }, []);

  const handleStart = async () => {
    const rt = runtimeRef.current;
    if (!rt) return;
    if (videoRef.current) rt.camera.attachVideoElement(videoRef.current);
    const [, stream, ok] = await Promise.all([
      rt.orchestra.unlock(),
      rt.camera.start(),
      rt.tracking.initialize(),
    ]);
    if (stream && ok && videoRef.current) {
      rt.tracking.startTracking(videoRef.current);
    }
  };

  const handleStop = () => {
    const rt = runtimeRef.current;
    if (!rt) return;
    rt.tracking.stopTracking();
    rt.camera.stop();
    rt.kinematics.reset();
    rt.orchestra.stop();
    setIsConducting(false);
    setRightDetected(false);
    setLeftDetected(false);
    setPlaybackState(rt.orchestra.getState());
  };

  const handleSelectScore = (nextId: MaestroModeId) => {
    setScoreId(nextId);
    const rt = runtimeRef.current;
    if (!rt) return;
    const score = rt.orchestra.setScore(nextId);
    const base = nextId === 'free-improvise' ? 104 : score.baseBpm;
    rt.kinematics.setBaseBpm(base);
    setBpm(base);
    setPlaybackState(rt.orchestra.getState());
  };

  const handleSwapHands = (checked: boolean) => {
    setSwapHands(checked);
    runtimeRef.current?.tracking.setSwapHands(checked);
    runtimeRef.current?.kinematics.reset();
  };

  const activeScore = CLASSICAL_SCORES.find((s) => s.id === scoreId) ?? CLASSICAL_SCORES[0];
  const isLive = cameraStatus === 'active' || cameraStatus === 'starting';

  return (
    <div className="mx-auto grid max-w-[1440px] grid-cols-1 gap-4 p-4 sm:p-6 lg:grid-cols-12">
      {/* Main Concert Hall Stage */}
      <section className="flex flex-col gap-4 lg:col-span-8 xl:col-span-9">
        {/* Mirrored Webcam + Baton Trail Canvas */}
        <div
          ref={containerRef}
          className="relative aspect-video w-full overflow-hidden rounded-2xl border border-amber-500/25 bg-zinc-950 shadow-2xl shadow-black/60"
        >
          <video
            ref={videoRef}
            playsInline
            muted
            className={`h-full w-full object-contain -scale-x-100 transition-opacity duration-300 ${
              cameraStatus === 'active' ? 'opacity-100' : 'opacity-0'
            }`}
          />
          <canvas
            ref={canvasRef}
            className="pointer-events-none absolute inset-0 h-full w-full"
          />

          {/* Top Concert-Hall HUD */}
          <div className="pointer-events-none absolute top-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={isConducting ? 'warning' : 'default'}>
                <Sparkles className="h-3 w-3" />
                {cameraStatus !== 'active'
                  ? 'Concert Hall Ready'
                  : isConducting
                    ? `Conducting • Beat ${playbackState.currentBeatInBar}/${playbackState.beatsPerBar}`
                    : rightDetected
                      ? 'Holding — Move right hand to resume'
                      : 'Raise right hand to conduct'}
              </Badge>
              {trackingStatus === 'loading' && (
                <Badge variant="warning">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  Loading Hand Landmarker...
                </Badge>
              )}
              {trackingStatus === 'ready' && cameraStatus === 'active' && (
                <Badge variant="info">
                  <Hand className="h-3 w-3" />
                  {delegate} • {fps} FPS
                </Badge>
              )}
            </div>

            {cameraStatus === 'active' && (
              <div className="flex items-center gap-2 font-mono text-xs">
                {playbackState.currentChordLabel && scoreId === 'free-improvise' && (
                  <Badge variant="success">{playbackState.currentChordLabel}</Badge>
                )}
                <Badge variant="warning">{bpm} BPM</Badge>
                <Badge variant="info">
                  <span className="font-serif italic text-sm leading-none">{dynamicMarking}</span>
                </Badge>
              </div>
            )}
          </div>

          {/* Idle Launch Overlay */}
          {cameraStatus === 'idle' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-zinc-950/95 p-6 text-center">
              <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border border-amber-500/35 bg-amber-500/10 text-amber-300 shadow-lg shadow-amber-500/10">
                <Sparkles className="h-8 w-8" />
              </div>
              <h2 className="text-xl font-semibold text-zinc-100">Virtual Maestro</h2>
              <p className="mt-1 text-xs font-medium text-amber-300">
                {activeScore.title} — {activeScore.composer} ({activeScore.timeSignature})
              </p>
              <p className="mt-2 max-w-md text-sm text-zinc-400">
                Wave your <strong className="text-amber-300">right hand</strong> to conduct tempo (stop for 1.5s to hold) and raise/lower your{' '}
                <strong className="text-cyan-300">left hand</strong> to shape dynamics from{' '}
                <em className="font-serif">pp</em> to <em className="font-serif">ff</em>.
              </p>
              <Button size="lg" className="mt-6 bg-amber-400 text-zinc-950 hover:bg-amber-300" onClick={() => void handleStart()}>
                <Play className="h-4 w-4 fill-current" />
                Start Camera &amp; Orchestra
              </Button>
            </div>
          )}

          {cameraStatus === 'starting' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-zinc-950/90 p-6 text-center">
              <Loader2 className="h-9 w-9 animate-spin text-amber-400" />
              <p className="mt-3 text-sm font-medium text-zinc-200">Opening Concert Hall...</p>
            </div>
          )}

          {cameraStatus === 'error' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-zinc-950/95 p-6 text-center">
              <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-rose-500/30 bg-rose-500/10 text-rose-400">
                <AlertTriangle className="h-7 w-7" />
              </div>
              <p className="max-w-md text-sm text-zinc-200">
                {cameraError?.code === 'PERMISSION_DENIED'
                  ? 'Camera permission was denied. Allow webcam access in your browser address bar and click Retry.'
                  : cameraError?.message || 'Unable to access webcam.'}
              </p>
              <Button variant="outline" className="mt-5" onClick={() => void handleStart()}>
                <RotateCcw className="h-4 w-4" />
                Retry Camera
              </Button>
            </div>
          )}
        </div>

        {/* Orchestra Stage Sections Layout (Glows with Live Music & Dynamics) */}
        <div className="rounded-2xl border border-zinc-800/90 bg-zinc-900/75 p-4 backdrop-blur-md">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Symphony Stage Layout
            </span>
            <span className="font-mono text-[11px] text-zinc-500">
              {activeScore.title} • {activeScore.timeSignature}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {SECTION_META.map((sec) => {
              const level = playbackState.sectionLevels[sec.id] ?? 0;
              const glowOpacity = Math.min(0.85, level * (0.35 + dynamics * 0.65));
              return (
                <div
                  key={sec.id}
                  style={{
                    boxShadow:
                      glowOpacity > 0.05
                        ? `0 0 ${Math.round(14 + glowOpacity * 24)}px rgba(${sec.glowRgb}, ${glowOpacity.toFixed(2)})`
                        : undefined,
                    borderColor:
                      glowOpacity > 0.08
                        ? `rgba(${sec.glowRgb}, ${(0.35 + glowOpacity * 0.65).toFixed(2)})`
                        : undefined,
                  }}
                  className="rounded-xl border border-zinc-800 bg-zinc-950/85 p-3 transition-all duration-100"
                >
                  <div className="flex items-center justify-between">
                    <span className={`text-sm font-semibold ${sec.colorClass}`}>{sec.name}</span>
                    <span
                      className="h-2 w-2 rounded-full transition-opacity"
                      style={{
                        backgroundColor: `rgb(${sec.glowRgb})`,
                        opacity: Math.max(0.2, glowOpacity),
                      }}
                    />
                  </div>
                  <p className="mt-0.5 text-[11px] text-zinc-500">{sec.role}</p>
                  <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
                    <div
                      className="h-full transition-all duration-75"
                      style={{
                        width: `${Math.round(level * 100)}%`,
                        backgroundColor: `rgb(${sec.glowRgb})`,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Right Conductor Control Rack */}
      <aside className="flex flex-col gap-3 lg:col-span-4 xl:col-span-3">
        {/* Session & Score Selector */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-1.5">
              <Music className="h-3.5 w-3.5 text-amber-400" />
              Conductor Podium
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <Button
              size="sm"
              variant={isLive ? 'destructive' : 'default'}
              className={`w-full ${!isLive ? 'bg-amber-400 text-zinc-950 hover:bg-amber-300' : ''}`}
              onClick={() => (isLive ? handleStop() : void handleStart())}
            >
              {isLive ? (
                <>
                  <PowerOff className="h-3.5 w-3.5" />
                  Stop Camera &amp; Orchestra
                </>
              ) : (
                <>
                  <Camera className="h-3.5 w-3.5" />
                  Start Camera &amp; Orchestra
                </>
              )}
            </Button>

            <div className="space-y-1">
              <label className="text-xs text-zinc-400">Classical Score / Mode</label>
              <select
                value={scoreId}
                onChange={(e) => handleSelectScore(e.target.value as MaestroModeId)}
                className="w-full rounded-lg border border-zinc-700/80 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100 outline-none focus:border-amber-400"
              >
                <option value="free-improvise">
                  ★ Free Improvise — Create Music with Hands
                </option>
                {CLASSICAL_SCORES.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title} ({s.timeSignature})
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-zinc-500">
                {scoreId === 'free-improvise'
                  ? 'Right X = Chords • Right Y = Woodwinds • Downbeat = Brass & Timpani'
                  : activeScore.composer}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
              <label className="flex items-center gap-2 text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showGuide}
                  onChange={(e) => setShowGuide(e.target.checked)}
                  className="rounded accent-amber-400"
                />
                <Compass className="h-3.5 w-3.5 text-amber-400" />
                Guide Pattern ({activeScore.timeSignature})
              </label>
              <label className="flex items-center gap-2 text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={swapHands}
                  onChange={(e) => handleSwapHands(e.target.checked)}
                  className="rounded accent-amber-400"
                />
                Swap L/R
              </label>
            </div>
          </CardContent>
        </Card>

        {/* Live BPM Gauge */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-1.5">
              <Gauge className="h-3.5 w-3.5 text-amber-400" />
              Live Tempo (Right Hand)
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5">
            <div className="flex items-baseline justify-between">
              <span className="font-mono text-3xl font-bold text-amber-300">{bpm}</span>
              <span className="font-mono text-xs text-zinc-400">
                BPM • Base {activeScore.baseBpm}
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-zinc-800">
              <div
                className="h-full bg-gradient-to-r from-amber-500 via-yellow-400 to-rose-400 transition-all duration-100"
                style={{ width: `${Math.min(100, Math.max(0, ((bpm - 52) / (195 - 52)) * 100))}%` }}
              />
            </div>
            <div className="flex justify-between font-mono text-[10px] text-zinc-500">
              <span>Adagio (60)</span>
              <span>Allegro (120)</span>
              <span>Presto (180+)</span>
            </div>
          </CardContent>
        </Card>

        {/* Live Volume / Dynamics Meter */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-1.5">
              <Volume2 className="h-3.5 w-3.5 text-cyan-400" />
              Dynamics &amp; Expression (Left Hand)
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5">
            <div className="flex items-baseline justify-between">
              <span className="font-serif text-3xl font-bold italic text-cyan-300">
                {dynamicMarking}
              </span>
              <span className="font-mono text-xs text-zinc-400">
                {leftDetected ? `${Math.round(dynamics * 100)}%` : 'Left hand idle'}
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-zinc-800">
              <div
                className="h-full bg-gradient-to-r from-cyan-600 via-cyan-400 to-emerald-300 transition-all duration-100"
                style={{ width: `${Math.round(dynamics * 100)}%` }}
              />
            </div>
            <div className="flex justify-between font-serif text-xs italic text-zinc-500">
              <span>pp</span>
              <span>p</span>
              <span>mf</span>
              <span>f</span>
              <span>ff</span>
            </div>
          </CardContent>
        </Card>
      </aside>
    </div>
  );
}

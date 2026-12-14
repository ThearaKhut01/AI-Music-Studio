import * as React from 'react';
import * as THREE from 'three';
import {
  AlertTriangle,
  Box,
  Camera,
  Hand,
  Layers,
  Loader2,
  Play,
  PowerOff,
  RotateCcw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { CameraEngine } from '@/engines/CameraEngine';
import { GestureEngine } from '@/engines/GestureEngine';
import { HandTrackingEngine } from '@/engines/HandTrackingEngine';
import type { CameraError, CameraStatus, TrackingDelegate, TrackingStatus } from '@/engines/types';
import {
  computeBlurBoxFromTwoPoints,
  INITIAL_CUBE_TRANSFORM,
  updateCubeTransformFromHands,
  type BlurBoxRect,
  type CubeTransform,
} from '@/spatial/spatialBoxMath';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';

type SpatialVisualMode = 'both' | 'cube-3d' | 'blur-box';

interface SpatialRuntime {
  camera: CameraEngine;
  tracking: HandTrackingEngine;
  gesture: GestureEngine;
}

const ACCENT_PRESETS = [
  { id: 'cyan', label: 'Cyan', hex: 0x22d3ee, css: '#22d3ee' },
  { id: 'emerald', label: 'Emerald', hex: 0x10b981, css: '#10b981' },
  { id: 'amber', label: 'Amber', hex: 0xfbbf24, css: '#fbbf24' },
  { id: 'rose', label: 'Rose', hex: 0xf43f5e, css: '#f43f5e' },
  { id: 'violet', label: 'Violet', hex: 0xa855f7, css: '#a855f7' },
] as const;

export function SpatialBoxLab() {
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const videoRef = React.useRef<HTMLVideoElement | null>(null);
  const threeCanvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const runtimeRef = React.useRef<SpatialRuntime | null>(null);

  const cubeTransformRef = React.useRef<CubeTransform>({ ...INITIAL_CUBE_TRANSFORM });
  const visualModeRef = React.useRef<SpatialVisualMode>('both');
  const blurPxRef = React.useRef<number>(18);
  const roughnessRef = React.useRef<number>(0.22);
  const accentHexRef = React.useRef<number>(0x22d3ee);
  const showWireframeRef = React.useRef<boolean>(true);
  const stampOnReleaseRef = React.useRef<boolean>(true);
  const wasBothPinchingRef = React.useRef<boolean>(false);
  const liveBlurRef = React.useRef<BlurBoxRect | null>(null);

  const [cameraStatus, setCameraStatus] = React.useState<CameraStatus>('idle');
  const [cameraError, setCameraError] = React.useState<CameraError | null>(null);
  const [trackingStatus, setTrackingStatus] = React.useState<TrackingStatus>('idle');
  const [delegate, setDelegate] = React.useState<TrackingDelegate>('GPU');
  const [fps, setFps] = React.useState(0);

  const [visualMode, setVisualMode] = React.useState<SpatialVisualMode>('both');
  const [blurPx, setBlurPx] = React.useState(18);
  const [roughness, setRoughness] = React.useState(0.22);
  const [accentId, setAccentId] = React.useState<(typeof ACCENT_PRESETS)[number]['id']>('cyan');
  const [showWireframe, setShowWireframe] = React.useState(true);
  const [stampOnRelease, setStampOnRelease] = React.useState(true);
  const [swapHands, setSwapHands] = React.useState(false);

  const [rightPinching, setRightPinching] = React.useState(false);
  const [leftPinching, setLeftPinching] = React.useState(false);
  const [liveBlurBox, setLiveBlurBox] = React.useState<BlurBoxRect | null>(null);
  const [pinnedBlurBoxes, setPinnedBlurBoxes] = React.useState<BlurBoxRect[]>([]);

  React.useEffect(() => {
    visualModeRef.current = visualMode;
  }, [visualMode]);
  React.useEffect(() => {
    blurPxRef.current = blurPx;
  }, [blurPx]);
  React.useEffect(() => {
    roughnessRef.current = roughness;
  }, [roughness]);
  React.useEffect(() => {
    showWireframeRef.current = showWireframe;
  }, [showWireframe]);
  React.useEffect(() => {
    stampOnReleaseRef.current = stampOnRelease;
  }, [stampOnRelease]);
  React.useEffect(() => {
    const preset = ACCENT_PRESETS.find((p) => p.id === accentId) ?? ACCENT_PRESETS[0];
    accentHexRef.current = preset.hex;
  }, [accentId]);

  // Three.js WebGL 3D Glass Cube Renderer + MediaPipe Hand Tracking lifecycle
  React.useEffect(() => {
    const camera = new CameraEngine();
    const tracking = new HandTrackingEngine();
    const gesture = new GestureEngine();
    runtimeRef.current = { camera, tracking, gesture };

    if (videoRef.current) {
      camera.attachVideoElement(videoRef.current);
    }

    // Initialize Three.js transparent WebGL scene layered over the webcam
    const canvas = threeCanvasRef.current;
    const container = containerRef.current;
    let renderer: THREE.WebGLRenderer | null = null;
    let scene: THREE.Scene | null = null;
    let threeCamera: THREE.PerspectiveCamera | null = null;
    let cubeMesh: THREE.Mesh | null = null;
    let cubeMat: THREE.MeshPhysicalMaterial | null = null;
    let edgeLines: THREE.LineSegments | null = null;
    let edgeMat: THREE.LineBasicMaterial | null = null;
    let cubeGeo: THREE.BoxGeometry | null = null;
    let edgeGeo: THREE.EdgesGeometry | null = null;
    let rafId = 0;

    if (canvas && container) {
      const rect = container.getBoundingClientRect();
      renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(Math.max(1, rect.width), Math.max(1, rect.height), false);

      scene = new THREE.Scene();
      threeCamera = new THREE.PerspectiveCamera(
        45,
        Math.max(1, rect.width) / Math.max(1, rect.height),
        0.1,
        100,
      );
      threeCamera.position.set(0, 0, 5.2);

      // Studio lighting for glass refraction & specular highlights
      const ambient = new THREE.AmbientLight(0xffffff, 0.9);
      const keyLight = new THREE.DirectionalLight(0xffffff, 2.2);
      keyLight.position.set(3, 4, 5);
      const rimLight = new THREE.PointLight(0x22d3ee, 4, 15);
      rimLight.position.set(-3, -2, 4);
      scene.add(ambient, keyLight, rimLight);

      cubeGeo = new THREE.BoxGeometry(1.4, 1.4, 1.4);
      cubeMat = new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        metalness: 0.08,
        roughness: roughnessRef.current,
        transmission: 0.88,
        thickness: 1.4,
        ior: 1.45,
        transparent: true,
        opacity: 0.52,
        clearcoat: 1.0,
        clearcoatRoughness: 0.12,
        emissive: new THREE.Color(accentHexRef.current),
        emissiveIntensity: 0.14,
      });

      cubeMesh = new THREE.Mesh(cubeGeo, cubeMat);
      edgeGeo = new THREE.EdgesGeometry(cubeGeo);
      edgeMat = new THREE.LineBasicMaterial({ color: accentHexRef.current });
      edgeLines = new THREE.LineSegments(edgeGeo, edgeMat);
      cubeMesh.add(edgeLines);
      scene.add(cubeMesh);
    }

    const syncThreeSize = () => {
      if (!renderer || !threeCamera || !containerRef.current) return;
      const r = containerRef.current.getBoundingClientRect();
      const w = Math.max(1, r.width);
      const h = Math.max(1, r.height);
      renderer.setSize(w, h, false);
      threeCamera.aspect = w / h;
      threeCamera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(syncThreeSize);
    if (container) ro.observe(container);

    let lastRenderMs = performance.now();
    const renderLoop = (now: number) => {
      const dtSec = Math.min(0.1, Math.max(0.004, (now - lastRenderMs) / 1000));
      lastRenderMs = now;

      if (renderer && scene && threeCamera && cubeMesh && cubeMat && edgeLines && edgeMat) {
        const showCube = visualModeRef.current === 'cube-3d' || visualModeRef.current === 'both';
        cubeMesh.visible = showCube;

        if (showCube) {
          const t = cubeTransformRef.current;
          cubeMesh.position.set(t.x, t.y, t.z);
          cubeMesh.rotation.set(t.rotX, t.rotY, t.rotZ);
          cubeMesh.scale.setScalar(t.scale);
          cubeMat.roughness = roughnessRef.current;
          cubeMat.emissive.setHex(accentHexRef.current);
          edgeMat.color.setHex(accentHexRef.current);
          edgeLines.visible = showWireframeRef.current;
        } else {
          // Keep idle spin ticking gently
          cubeTransformRef.current.rotY += dtSec * 0.25;
        }
        renderer.render(scene, threeCamera);
      }
      rafId = requestAnimationFrame(renderLoop);
    };
    rafId = requestAnimationFrame(renderLoop);

    let lastFrameMs = performance.now();
    let lastUiSyncMs = 0;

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
      const dtSec = Math.min(0.1, Math.max(0.004, (frame.timestampMs - lastFrameMs) / 1000));
      lastFrameMs = frame.timestampMs;

      const gf = gesture.processFrame(frame);
      const rTip = gf.right.indexTip;
      const lTip = gf.left.indexTip;
      const rPinch = gf.right.isPinching;
      const lPinch = gf.left.isPinching;

      // Update 3D Glass Cube transform
      cubeTransformRef.current = updateCubeTransformFromHands(
        cubeTransformRef.current,
        rTip,
        rPinch,
        lTip,
        lPinch,
        dtSec,
      );

      // Update Frosted Blur Box when both hands pinch
      const bothPinching = Boolean(rTip && lTip && rPinch && lPinch);
      if (visualModeRef.current === 'blur-box' || visualModeRef.current === 'both') {
        if (bothPinching && rTip && lTip) {
          const box = computeBlurBoxFromTwoPoints(lTip, rTip, blurPxRef.current, 'live-blur');
          liveBlurRef.current = box;
          setLiveBlurBox(box);
        } else {
          if (wasBothPinchingRef.current && liveBlurRef.current && stampOnReleaseRef.current) {
            const stamped: BlurBoxRect = {
              ...liveBlurRef.current,
              id: `blur-${Date.now()}`,
            };
            setPinnedBlurBoxes((prev) => [...prev.slice(-7), stamped]);
          }
          if (liveBlurRef.current !== null) {
            liveBlurRef.current = null;
            setLiveBlurBox(null);
          }
        }
      } else if (liveBlurRef.current !== null) {
        liveBlurRef.current = null;
        setLiveBlurBox(null);
      }
      wasBothPinchingRef.current = bothPinching;

      const now = performance.now();
      if (now - lastUiSyncMs >= 70) {
        lastUiSyncMs = now;
        setFps(frame.fps);
        setRightPinching(rPinch);
        setLeftPinching(lPinch);
      }
    });

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      tracking.dispose();
      camera.dispose();
      cubeGeo?.dispose();
      cubeMat?.dispose();
      edgeGeo?.dispose();
      edgeMat?.dispose();
      renderer?.dispose();
      runtimeRef.current = null;
    };
  }, []);

  const handleStart = async () => {
    const rt = runtimeRef.current;
    if (!rt) return;
    if (videoRef.current) rt.camera.attachVideoElement(videoRef.current);
    const [stream, ok] = await Promise.all([rt.camera.start(), rt.tracking.initialize()]);
    if (stream && ok && videoRef.current) {
      rt.tracking.startTracking(videoRef.current);
    }
  };

  const handleStop = () => {
    const rt = runtimeRef.current;
    if (!rt) return;
    rt.tracking.stopTracking();
    rt.camera.stop();
    rt.gesture.reset();
    setLiveBlurBox(null);
    setRightPinching(false);
    setLeftPinching(false);
  };

  const handleResetCube = () => {
    cubeTransformRef.current = { ...INITIAL_CUBE_TRANSFORM };
  };

  const handleSwapHands = (checked: boolean) => {
    setSwapHands(checked);
    runtimeRef.current?.tracking.setSwapHands(checked);
    runtimeRef.current?.gesture.reset();
  };

  const activeAccent = ACCENT_PRESETS.find((p) => p.id === accentId) ?? ACCENT_PRESETS[0];
  const isLive = cameraStatus === 'active' || cameraStatus === 'starting';

  return (
    <div className="mx-auto grid max-w-[1440px] grid-cols-1 gap-4 p-4 sm:p-6 lg:grid-cols-12">
      {/* Main 3D Spatial Webcam Stage */}
      <section className="flex flex-col gap-4 lg:col-span-8 xl:col-span-9">
        <div
          ref={containerRef}
          className="relative aspect-video w-full overflow-hidden rounded-2xl border border-cyan-500/25 bg-zinc-950 shadow-2xl shadow-black/60"
        >
          {/* Mirrored Webcam Video */}
          <video
            ref={videoRef}
            playsInline
            muted
            className={`h-full w-full object-contain -scale-x-100 transition-opacity duration-300 ${
              cameraStatus === 'active' ? 'opacity-100' : 'opacity-0'
            }`}
          />

          {/* Pinned & Live Frosted Blur Boxes (Real CSS backdrop-filter: blur over webcam) */}
          {(visualMode === 'blur-box' || visualMode === 'both') &&
            [...pinnedBlurBoxes, ...(liveBlurBox ? [liveBlurBox] : [])].map((box) => {
              const isDrawing = box.id === 'live-blur';
              return (
                <div
                  key={box.id}
                  style={{
                    left: `${box.left * 100}%`,
                    top: `${box.top * 100}%`,
                    width: `${box.width * 100}%`,
                    height: `${box.height * 100}%`,
                    backdropFilter: `blur(${box.blurPx}px) saturate(140%)`,
                    WebkitBackdropFilter: `blur(${box.blurPx}px) saturate(140%)`,
                    transform: `perspective(900px) rotateZ(${box.tiltDeg.toFixed(1)}deg)`,
                    borderColor: isDrawing ? activeAccent.css : 'rgba(255,255,255,0.28)',
                    boxShadow: isDrawing
                      ? `0 0 28px ${activeAccent.css}55, inset 0 0 18px ${activeAccent.css}22`
                      : '0 8px 32px rgba(0,0,0,0.35), inset 0 1px 0 rgba(255,255,255,0.25)',
                  }}
                  className="pointer-events-none absolute rounded-2xl border bg-white/10 transition-[border-color] duration-100"
                >
                  <span className="absolute top-2 left-2.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-white/80 drop-shadow">
                    {isDrawing ? 'Sizing Blur Box...' : `Blur ${box.blurPx}px`}
                  </span>
                </div>
              );
            })}

          {/* Three.js Transparent WebGL 3D Glass Cube Canvas */}
          <canvas
            ref={threeCanvasRef}
            className="pointer-events-none absolute inset-0 h-full w-full"
          />

          {/* Top HUD */}
          <div className="pointer-events-none absolute top-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={cameraStatus === 'active' ? 'info' : 'default'}>
                <Box className="h-3 w-3" />
                {cameraStatus === 'active'
                  ? rightPinching && leftPinching
                    ? 'Two-Hand Pinch: Scaling 3D Cube & Drawing Blur Box'
                    : rightPinching
                      ? 'Right Pinch: Dragging 3D Cube'
                      : leftPinching
                        ? 'Left Pinch: Rotating 3D Cube'
                        : 'Pinch 1 hand to drag/rotate • Pinch 2 hands to scale & blur'
                  : 'Spatial 3D Box Ready'}
              </Badge>
              {trackingStatus === 'loading' && (
                <Badge variant="warning">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  Loading Hand Landmarker...
                </Badge>
              )}
              {trackingStatus === 'ready' && cameraStatus === 'active' && (
                <Badge variant="default">
                  <Hand className="h-3 w-3" />
                  {delegate} • {fps} FPS
                </Badge>
              )}
            </div>
          </div>

          {/* Idle Launch Overlay */}
          {cameraStatus === 'idle' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-zinc-950/95 p-6 text-center">
              <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border border-cyan-500/35 bg-cyan-500/10 text-cyan-300 shadow-lg shadow-cyan-500/10">
                <Box className="h-8 w-8" />
              </div>
              <h2 className="text-xl font-semibold text-zinc-100">
                Spatial 3D Glass Cube &amp; Frosted Blur Box
              </h2>
              <p className="mt-2 max-w-md text-sm text-zinc-400">
                Pinch with your <strong className="text-cyan-300">right hand</strong> to grab and
                move the 3D glass cube, <strong className="text-amber-300">left hand</strong> to
                rotate it, or pinch with <strong className="text-emerald-300">both hands</strong> to
                scale the 3D cube and draw frosted blur boxes over your webcam.
              </p>
              <Button size="lg" className="mt-6" onClick={() => void handleStart()}>
                <Play className="h-4 w-4 fill-current" />
                Start Spatial 3D Camera
              </Button>
            </div>
          )}

          {cameraStatus === 'starting' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-zinc-950/90 p-6 text-center">
              <Loader2 className="h-9 w-9 animate-spin text-cyan-400" />
              <p className="mt-3 text-sm font-medium text-zinc-200">Starting Camera...</p>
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
      </section>

      {/* Right Spatial Controls Rack */}
      <aside className="flex flex-col gap-3 lg:col-span-4 xl:col-span-3">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-1.5">
              <Layers className="h-3.5 w-3.5 text-cyan-400" />
              Spatial 3D &amp; Blur Controls
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <Button
              size="sm"
              variant={isLive ? 'destructive' : 'default'}
              className="w-full"
              onClick={() => (isLive ? handleStop() : void handleStart())}
            >
              {isLive ? (
                <>
                  <PowerOff className="h-3.5 w-3.5" />
                  Stop Camera
                </>
              ) : (
                <>
                  <Camera className="h-3.5 w-3.5" />
                  Start Camera
                </>
              )}
            </Button>

            {/* Mode Selector */}
            <div className="space-y-1">
              <label className="text-xs text-zinc-400">Display Mode</label>
              <select
                value={visualMode}
                onChange={(e) => setVisualMode(e.target.value as SpatialVisualMode)}
                className="w-full rounded-lg border border-zinc-700/80 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100 outline-none focus:border-cyan-400"
              >
                <option value="both">Both: 3D Glass Cube + Frosted Blur Box</option>
                <option value="cube-3d">3D Glass Cube Only (Three.js)</option>
                <option value="blur-box">Frosted Blur Box Only (Glassmorphism)</option>
              </select>
            </div>

            {/* Frosted Blur Strength */}
            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-zinc-400">Blur Box Strength</span>
                <span className="font-mono text-zinc-300">{blurPx}px</span>
              </div>
              <input
                type="range"
                min={4}
                max={40}
                step={1}
                value={blurPx}
                onChange={(e) => setBlurPx(parseInt(e.target.value, 10))}
                className="w-full accent-cyan-400 cursor-pointer"
              />
            </div>

            {/* 3D Glass Cube Frost / Roughness */}
            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-zinc-400">3D Cube Glass Frost</span>
                <span className="font-mono text-zinc-300">{Math.round(roughness * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.05}
                max={0.85}
                step={0.01}
                value={roughness}
                onChange={(e) => setRoughness(parseFloat(e.target.value))}
                className="w-full accent-emerald-400 cursor-pointer"
              />
            </div>

            {/* Neon Accent Color */}
            <div className="space-y-1.5">
              <span className="text-xs text-zinc-400">Glass Edge Glow</span>
              <div className="flex items-center gap-2">
                {ACCENT_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setAccentId(p.id)}
                    title={p.label}
                    style={{ backgroundColor: p.css }}
                    className={`h-6 w-6 rounded-full border-2 transition-transform cursor-pointer ${
                      accentId === p.id ? 'border-white scale-110' : 'border-zinc-800 opacity-70'
                    }`}
                  />
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
              <label className="flex items-center gap-2 text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showWireframe}
                  onChange={(e) => setShowWireframe(e.target.checked)}
                  className="rounded accent-cyan-400"
                />
                Neon Edges
              </label>
              <label className="flex items-center gap-2 text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={stampOnRelease}
                  onChange={(e) => setStampOnRelease(e.target.checked)}
                  className="rounded accent-cyan-400"
                />
                Pin Blur on Release
              </label>
              <label className="flex items-center gap-2 text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={swapHands}
                  onChange={(e) => handleSwapHands(e.target.checked)}
                  className="rounded accent-cyan-400"
                />
                Swap L/R
              </label>
            </div>

            <div className="flex gap-2 pt-1">
              <Button size="sm" variant="outline" className="flex-1" onClick={handleResetCube}>
                <RotateCcw className="h-3.5 w-3.5" />
                Reset Cube
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="flex-1"
                disabled={pinnedBlurBoxes.length === 0}
                onClick={() => setPinnedBlurBoxes([])}
              >
                <Trash2 className="h-3.5 w-3.5" />
                Clear Blurs ({pinnedBlurBoxes.length})
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Gesture Cheat Sheet */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
              Hand Gestures
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs text-zinc-300">
            <p>
              <strong className="text-cyan-300">Right Hand Pinch:</strong> Grab &amp; drag the 3D
              Glass Cube in space.
            </p>
            <p>
              <strong className="text-amber-300">Left Hand Pinch:</strong> Rotate the 3D Glass Cube
              in 3D.
            </p>
            <p>
              <strong className="text-emerald-300">Both Hands Pinch:</strong> Stretch/scale the 3D
              cube AND draw a frosted Blur Box between your hands (release to pin it on screen).
            </p>
          </CardContent>
        </Card>
      </aside>
    </div>
  );
}

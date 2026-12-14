import * as React from 'react';
import {
  Box,
  Globe,
  HelpCircle,
  Music2,
  Power,
  PowerOff,
  Sparkles,
  Square,
  Video,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AirPianoDeck } from '@/components/AirPianoDeck';
import { CameraStage } from '@/components/CameraStage';
import { ControlRack } from '@/components/ControlRack';
import { GestureGuideModal } from '@/components/GestureGuideModal';
import { SpatialBoxLab } from '@/components/SpatialBoxLab';
import { VirtualMaestro } from '@/components/VirtualMaestro';
import { WaveformVisualizer } from '@/components/WaveformVisualizer';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { StudioController, type StudioSnapshot } from '@/controllers/StudioController';
import { TRANSLATIONS } from '@/i18n/translations';

export function App() {
  const [controller, setController] = React.useState<StudioController | null>(null);
  const [snapshot, setSnapshot] = React.useState<StudioSnapshot | null>(null);
  const [guideOpen, setGuideOpen] = React.useState(false);
  const [appMode, setAppMode] = React.useState<'studio' | 'maestro' | 'spatial'>('studio');

  // Create & dispose StudioController cleanly per effect lifecycle (StrictMode-safe)
  React.useEffect(() => {
    const instance = new StudioController();
    setController(instance);
    setSnapshot(instance.getSnapshot());

    const unsub = instance.events.on('snapshot', (next) => {
      setSnapshot(next);
    });

    return () => {
      unsub();
      instance.dispose();
    };
  }, []);

  React.useEffect(() => {
    if (!controller) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'SELECT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.code === 'Escape') {
        if (guideOpen) {
          setGuideOpen(false);
        } else if (controller.spatial.getCalibrationStep() !== 'idle') {
          controller.cancelCalibration();
        } else {
          controller.panicAllNotesOff();
        }
      } else if (e.code === 'Space' && !e.repeat) {
        e.preventDefault();
        if (controller.recording.getIsRecording()) {
          void controller.stopRecording();
        } else {
          controller.startRecording();
        }
      } else if (e.key === 'm' || e.key === 'M') {
        void controller.setMetronomeEnabled(!controller.audio.isMetronomeEnabled());
      } else if (e.key === '1') {
        controller.setInstrument('air-piano');
      } else if (e.key === '2') {
        controller.setInstrument('air-synth');
      } else if (e.key === '3') {
        controller.setInstrument('air-drums');
      } else if (e.key === '4') {
        controller.setInstrument('air-bass');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [controller, guideOpen]);

  if (!controller || !snapshot) {
    return <div className="min-h-screen bg-zinc-950" />;
  }

  const t = TRANSLATIONS[snapshot.locale];
  const isStudioActive =
    snapshot.cameraStatus === 'active' || snapshot.cameraStatus === 'starting';

  const formatTimer = (ms: number) => {
    const totalSec = Math.floor(ms / 1000);
    const mins = String(Math.floor(totalSec / 60)).padStart(2, '0');
    const secs = String(totalSec % 60).padStart(2, '0');
    return `${mins}:${secs}`;
  };

  const switchMode = (nextMode: 'studio' | 'maestro' | 'spatial') => {
    if (nextMode === appMode) return;
    if (nextMode !== 'studio') {
      controller.stopStudio();
    }
    setAppMode(nextMode);
  };

  return (
    <div className="studio-grid-bg min-h-screen bg-zinc-950 text-zinc-100">
      {/* Studio Top Bar */}
      <header className="sticky top-0 z-30 border-b border-zinc-800/80 bg-zinc-950/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-emerald-500/40 bg-emerald-500/15 text-emerald-400">
              <Music2 className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight text-zinc-100 leading-tight">
                {appMode === 'maestro'
                  ? 'Virtual Maestro'
                  : appMode === 'spatial'
                    ? 'Spatial 3D Box Lab'
                    : t.appTitle}
              </h1>
              <p className="text-[11px] text-zinc-400">
                {appMode === 'maestro'
                  ? 'Webcam Orchestra Conductor • Tempo & Dynamics'
                  : appMode === 'spatial'
                    ? 'Three.js 3D Glass Cube • Frosted Blur Boxes'
                    : t.appSubtitle}
              </p>
            </div>

            {/* Mode Switcher: Air Studio | Virtual Maestro | Spatial 3D Box */}
            <div className="ml-1 inline-flex rounded-lg border border-zinc-800 bg-zinc-900/90 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => switchMode('studio')}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                  appMode === 'studio'
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Music2 className="h-3.5 w-3.5" />
                Air Studio
              </button>
              <button
                type="button"
                onClick={() => switchMode('maestro')}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                  appMode === 'maestro'
                    ? 'bg-amber-500/20 text-amber-300'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                Virtual Maestro
              </button>
              <button
                type="button"
                onClick={() => switchMode('spatial')}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                  appMode === 'spatial'
                    ? 'bg-cyan-500/20 text-cyan-300'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Box className="h-3.5 w-3.5" />
                3D Box / Blur
              </button>
            </div>
          </div>

          {appMode === 'studio' && (
          <div className="flex flex-wrap items-center gap-2">
            {/* Live Web Audio Oscilloscope */}
            <WaveformVisualizer controller={controller} />

            {/* Audio Engine Unlock Status */}
            {snapshot.audioUnlocked ? (
              <Badge variant="success">
                <Volume2 className="h-3 w-3" />
                {t.audioUnlocked}
              </Badge>
            ) : (
              <Button
                size="sm"
                variant="outline"
                onClick={() => void controller.unlockAudio()}
              >
                <VolumeX className="h-3.5 w-3.5 text-amber-400" />
                {t.enableAudio}
              </Button>
            )}

            {/* Record Stage Video + Studio Audio (.webm) */}
            <Button
              size="sm"
              variant={snapshot.isVideoRecording ? 'destructive' : 'outline'}
              disabled={snapshot.cameraStatus !== 'active' && !snapshot.isVideoRecording}
              onClick={() =>
                snapshot.isVideoRecording
                  ? controller.stopVideoRecording()
                  : controller.startVideoRecording()
              }
            >
              {snapshot.isVideoRecording ? (
                <>
                  <Square className="h-3 w-3 fill-current" />
                  {t.recordVideoStop} ({formatTimer(snapshot.videoRecordingElapsedMs)})
                </>
              ) : (
                <>
                  <Video className="h-3.5 w-3.5 text-rose-400" />
                  {t.recordVideoStart}
                </>
              )}
            </Button>

            {/* Panic / All Notes Off */}
            <Button
              size="sm"
              variant="outline"
              onClick={() => controller.panicAllNotesOff()}
              disabled={snapshot.activeNotes.length === 0 && !snapshot.sustainActive}
            >
              {t.panicAllNotesOff}
            </Button>

            {/* Gesture Guide */}
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setGuideOpen(true)}
              title={t.gestureGuideTitle}
            >
              <HelpCircle className="h-3.5 w-3.5" />
              {t.gestureGuideButton}
            </Button>

            {/* English / Khmer Language Toggle */}
            <Button
              size="sm"
              variant="ghost"
              onClick={() => controller.setLocale(snapshot.locale === 'en' ? 'km' : 'en')}
              title="Switch Language (English / Khmer)"
            >
              <Globe className="h-3.5 w-3.5" />
              {snapshot.locale === 'en' ? 'EN / ខ្មែរ' : 'ខ្មែរ / EN'}
            </Button>

            {/* Primary Start / Stop Studio Control */}
            <Button
              size="sm"
              variant={isStudioActive ? 'destructive' : 'default'}
              onClick={() =>
                isStudioActive ? controller.stopStudio() : void controller.startStudio()
              }
            >
              {isStudioActive ? (
                <>
                  <PowerOff className="h-3.5 w-3.5" />
                  {t.stopStudio}
                </>
              ) : (
                <>
                  <Power className="h-3.5 w-3.5" />
                  {t.startStudio}
                </>
              )}
            </Button>
          </div>
          )}
        </div>
      </header>

      {/* Main Workspace */}
      {appMode === 'maestro' ? (
        <VirtualMaestro />
      ) : appMode === 'spatial' ? (
        <SpatialBoxLab />
      ) : (
        <main className="mx-auto grid max-w-[1440px] grid-cols-1 gap-4 p-4 sm:p-6 lg:grid-cols-12">
          {/* Left/Center Performance Stage */}
          <section className="flex flex-col gap-4 lg:col-span-8 xl:col-span-9">
            <CameraStage controller={controller} snapshot={snapshot} t={t} />
            <AirPianoDeck controller={controller} snapshot={snapshot} t={t} />
          </section>

          {/* Right Control & Telemetry Rack */}
          <aside className="lg:col-span-4 xl:col-span-3">
            <ControlRack controller={controller} snapshot={snapshot} t={t} />
          </aside>
        </main>
      )}

      <GestureGuideModal
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
        locale={snapshot.locale}
        t={t}
      />
    </div>
  );
}

export default App;

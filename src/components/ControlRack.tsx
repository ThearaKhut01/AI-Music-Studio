import * as React from 'react';
import {
  Cable,
  Circle,
  Crosshair,
  Disc,
  Download,
  FileAudio,
  Music,
  Play,
  Repeat,
  RotateCcw,
  Sliders,
  Square,
  Timer,
  Trash2,
  Volume2,
} from 'lucide-react';
import type { StudioController, StudioSnapshot } from '@/controllers/StudioController';
import { detectActiveWebGLRenderer } from '@/engines/HandTrackingEngine';
import type {
  KeyLayoutId,
  LeftHandControlMode,
  PinchSensitivityPreset,
  RootNoteName,
  TrackingDelegatePreference,
} from '@/engines/types';
import type { TranslationDictionary } from '@/i18n/translations';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';

interface ControlRackProps {
  controller: StudioController;
  snapshot: StudioSnapshot;
  t: TranslationDictionary;
}

function formatDuration(ms: number): string {
  const sec = Math.max(0.1, ms / 1000);
  return `${sec.toFixed(1)}s`;
}

export function ControlRack({ controller, snapshot, t }: ControlRackProps) {
  const gpuRenderer = React.useMemo(() => detectActiveWebGLRenderer(), []);
  // Visual pinch meter: ratio 0.15 (full pinch) .. 0.85 (open hand)
  const pinchProgress = Math.min(
    100,
    Math.max(0, ((0.85 - snapshot.rightPinchRatio) / (0.85 - 0.25)) * 100),
  );

  return (
    <div className="flex flex-col gap-3">
      {/* Live Hand & Audio Telemetry */}
      <Card>
        <CardHeader>
          <CardTitle>{t.rightHandLabel} &amp; {t.leftHandLabel}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {/* Right Hand Status */}
          <div className="rounded-lg border border-zinc-800 bg-zinc-950/70 p-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-zinc-300">{t.rightHandLabel}</span>
              {snapshot.rightDetected ? (
                <Badge variant={snapshot.rightPinching ? 'success' : 'info'}>
                  {snapshot.rightPinching ? t.pinchActive : t.pinchReady}
                </Badge>
              ) : (
                <Badge variant="default">{t.noHandDetected}</Badge>
              )}
            </div>
            <div className="mt-2 flex items-center gap-2">
              <span className="w-12 font-mono text-[10px] text-zinc-500">{t.pinchRatioLabel}</span>
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-zinc-800">
                <div
                  className={`h-full transition-all duration-75 ${
                    snapshot.rightPinching ? 'bg-emerald-400' : 'bg-cyan-400'
                  }`}
                  style={{ width: `${snapshot.rightDetected ? pinchProgress : 0}%` }}
                />
              </div>
              <span className="w-10 text-right font-mono text-[10px] text-zinc-400">
                {snapshot.rightDetected ? snapshot.rightPinchRatio.toFixed(2) : '—'}
              </span>
            </div>
          </div>

          {/* Left Hand Status */}
          <div className="rounded-lg border border-zinc-800 bg-zinc-950/70 p-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-zinc-300">{t.leftHandLabel}</span>
              {snapshot.leftDetected ? (
                <Badge variant={snapshot.leftPinching ? 'warning' : 'default'}>
                  {snapshot.leftPinching ? t.pinchActive : t.pinchReady}
                </Badge>
              ) : (
                <Badge variant="default">{t.noHandDetected}</Badge>
              )}
            </div>
          </div>

          {/* Live Output Level Meter */}
          <div className="flex items-center gap-2 pt-0.5">
            <Volume2 className="h-3.5 w-3.5 text-zinc-400" />
            <span className="w-12 text-[11px] text-zinc-400">{t.outputLevel}</span>
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-zinc-800">
              <div
                className="h-full bg-gradient-to-r from-emerald-500 via-emerald-400 to-cyan-300 transition-all duration-75"
                style={{ width: `${Math.round(snapshot.outputLevel * 100)}%` }}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Camera Calibration */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-1.5">
            <Crosshair className="h-3.5 w-3.5 text-emerald-400" />
            {t.calibratingTitle}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2.5">
          <div className="flex gap-2">
            <Button
              size="sm"
              className="flex-1"
              variant={snapshot.calibrationStep !== 'idle' ? 'secondary' : 'default'}
              disabled={snapshot.cameraStatus !== 'active'}
              onClick={() =>
                snapshot.calibrationStep === 'idle'
                  ? controller.startCalibration()
                  : controller.cancelCalibration()
              }
            >
              <Crosshair className="h-3.5 w-3.5" />
              {snapshot.calibrationStep === 'idle' ? t.calibrateZone : t.calibrateCancel}
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => controller.resetCalibration()}
              title={t.calibrateReset}
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </Button>
          </div>
          <p className="font-mono text-[10px] text-zinc-500">
            X: {(snapshot.calibrationBox.left * 100).toFixed(0)}%–
            {(snapshot.calibrationBox.right * 100).toFixed(0)}% • Y:{' '}
            {(snapshot.calibrationBox.top * 100).toFixed(0)}%–
            {(snapshot.calibrationBox.bottom * 100).toFixed(0)}%
          </p>
        </CardContent>
      </Card>

      {/* Musical & Audio Settings */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-1.5">
            <Sliders className="h-3.5 w-3.5 text-cyan-400" />
            {snapshot.instrumentId === 'air-synth'
              ? t.instrumentAirSynth
              : snapshot.instrumentId === 'air-drums'
                ? t.instrumentAirDrums
                : snapshot.instrumentId === 'air-bass'
                  ? t.instrumentAirBass
                  : t.instrumentAirPiano}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {/* Scale, Root Key & Chord Mode (melodic instruments only) */}
          {snapshot.instrumentId !== 'air-drums' && (
            <>
              <div className="grid grid-cols-3 gap-2">
                <div className="space-y-1">
                  <label className="text-xs text-zinc-400">{t.rootNoteLabel}</label>
                  <select
                    value={snapshot.rootNote}
                    onChange={(e) => controller.setRootNote(e.target.value as RootNoteName)}
                    className="w-full rounded-lg border border-zinc-700/80 bg-zinc-950 px-2 py-1.5 font-mono text-xs text-zinc-100 outline-none focus:border-emerald-500"
                  >
                    {(['C', 'D', 'E', 'F', 'G', 'A', 'B'] as const).map((note) => (
                      <option key={note} value={note}>
                        {note}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="col-span-2 space-y-1">
                  <label className="text-xs text-zinc-400">{t.keyLayoutLabel}</label>
                  <select
                    value={snapshot.keyLayoutId}
                    onChange={(e) => controller.setKeyLayout(e.target.value as KeyLayoutId)}
                    className="w-full rounded-lg border border-zinc-700/80 bg-zinc-950 px-2 py-1.5 text-xs text-zinc-100 outline-none focus:border-emerald-500"
                  >
                    <option value="major-2oct">{t.layoutTwoOctaves}</option>
                    <option value="major-1oct">{t.layoutOneOctave}</option>
                    <option value="minor-2oct">{t.layoutMinorTwoOctaves}</option>
                    <option value="pentatonic-2oct">{t.layoutPentatonic}</option>
                    <option value="blues-2oct">{t.layoutBlues}</option>
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-zinc-400">{t.chordModeLabel}</span>
                <div className="inline-flex rounded-lg border border-zinc-800 bg-zinc-950 p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => controller.setChordMode(false)}
                    className={`rounded-md px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                      !snapshot.chordMode
                        ? 'bg-zinc-800 text-zinc-100'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {t.chordModeSingle}
                  </button>
                  <button
                    type="button"
                    onClick={() => controller.setChordMode(true)}
                    className={`rounded-md px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                      snapshot.chordMode
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {t.chordModeTriad}
                  </button>
                </div>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-zinc-400">{t.playModeLabel}</span>
                <div className="inline-flex rounded-lg border border-zinc-800 bg-zinc-950 p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => controller.setPlayMode('lock')}
                    className={`rounded-md px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                      snapshot.playMode === 'lock'
                        ? 'bg-zinc-800 text-zinc-100'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {t.playModeLock}
                  </button>
                  <button
                    type="button"
                    onClick={() => controller.setPlayMode('glide')}
                    className={`rounded-md px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                      snapshot.playMode === 'glide'
                        ? 'bg-cyan-500/20 text-cyan-300'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {t.playModeGlide}
                  </button>
                </div>
              </div>
            </>
          )}

          {/* Left-Hand Control Mode (melodic instruments; in Drums, left hand strikes pads) */}
          {snapshot.instrumentId !== 'air-drums' && (
            <div className="space-y-1">
              <label className="text-xs text-zinc-400">{t.leftHandControlLabel}</label>
              <select
                value={snapshot.leftControlMode}
                onChange={(e) => controller.setLeftControlMode(e.target.value as LeftHandControlMode)}
                className="w-full rounded-lg border border-zinc-700/80 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100 outline-none focus:border-emerald-500"
              >
                <option value="sustain">{t.leftModeSustain}</option>
                <option value="octave">{t.leftModeOctave}</option>
                <option value="volume">{t.leftModeVolume}</option>
                <option value="off">{t.leftModeOff}</option>
              </select>
            </div>
          )}

          {/* Pinch Sensitivity */}
          <div className="space-y-1">
            <label className="text-xs text-zinc-400">{t.pinchSensitivityLabel}</label>
            <select
              value={snapshot.pinchSensitivity}
              onChange={(e) =>
                controller.setPinchSensitivity(e.target.value as PinchSensitivityPreset)
              }
              className="w-full rounded-lg border border-zinc-700/80 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100 outline-none focus:border-emerald-500"
            >
              <option value="tight">{t.sensitivityTight}</option>
              <option value="balanced">{t.sensitivityBalanced}</option>
              <option value="easy">{t.sensitivityEasy}</option>
            </select>
          </div>

          {/* Metronome & Tempo */}
          <div className="rounded-lg border border-zinc-800 bg-zinc-950/60 p-2.5 space-y-2">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => void controller.setMetronomeEnabled(!snapshot.metronomeEnabled)}
                className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs font-medium transition-colors cursor-pointer ${
                  snapshot.metronomeEnabled
                    ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                    : 'border-zinc-700 bg-zinc-900 text-zinc-300 hover:border-zinc-600'
                }`}
              >
                <Timer className="h-3.5 w-3.5" />
                {t.metronomeLabel}
              </button>
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4].map((beat) => (
                  <span
                    key={beat}
                    className={`h-2 w-2 rounded-full transition-colors ${
                      snapshot.metronomeEnabled && snapshot.metronomeBeat === beat
                        ? beat === 1
                          ? 'bg-emerald-400'
                          : 'bg-cyan-400'
                        : 'bg-zinc-700'
                    }`}
                  />
                ))}
                <span className="ml-1.5 font-mono text-[11px] text-zinc-300">
                  {snapshot.metronomeBpm} BPM
                </span>
              </div>
            </div>
            <input
              type="range"
              min={60}
              max={180}
              step={2}
              value={snapshot.metronomeBpm}
              onChange={(e) => controller.setMetronomeBpm(parseInt(e.target.value, 10))}
              className="w-full accent-emerald-500 cursor-pointer"
            />
          </div>

          {/* Master Volume */}
          <div className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="text-zinc-400">{t.masterVolume}</span>
              <span className="font-mono text-zinc-300">
                {Math.round(snapshot.masterVolume * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={snapshot.masterVolume}
              onChange={(e) => controller.setMasterVolume(parseFloat(e.target.value))}
              className="w-full accent-emerald-500 cursor-pointer"
            />
          </div>

          {/* Studio Reverb */}
          <div className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="text-zinc-400">{t.reverbMix}</span>
              <span className="font-mono text-zinc-300">
                {Math.round(snapshot.reverbWet * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={0.75}
              step={0.01}
              value={snapshot.reverbWet}
              onChange={(e) => controller.setReverbWet(parseFloat(e.target.value))}
              className="w-full accent-cyan-400 cursor-pointer"
            />
          </div>

          {/* Tempo-Synced Delay */}
          <div className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="text-zinc-400">{t.delayMix}</span>
              <span className="font-mono text-zinc-300">
                {Math.round(snapshot.delayWet * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={0.55}
              step={0.01}
              value={snapshot.delayWet}
              onChange={(e) => controller.setDelayWet(parseFloat(e.target.value))}
              className="w-full accent-violet-400 cursor-pointer"
            />
          </div>

          {/* Tracking Engine (GPU / CPU Switcher) */}
          <div className="space-y-1 pt-1">
            <label className="text-xs text-zinc-400">{t.trackingEngineLabel}</label>
            <select
              value={snapshot.trackingDelegatePref}
              onChange={(e) =>
                void controller.setTrackingDelegatePreference(
                  e.target.value as TrackingDelegatePreference,
                )
              }
              className="w-full rounded-lg border border-zinc-700/80 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100 outline-none focus:border-emerald-500"
            >
              <option value="auto">{t.trackingEngineAuto}</option>
              <option value="GPU">{t.trackingEngineGpu}</option>
              <option value="CPU">{t.trackingEngineCpu}</option>
            </select>
            <p className="truncate font-mono text-[10px] text-zinc-500" title={gpuRenderer}>
              WebGL: {gpuRenderer}
            </p>
          </div>

          {/* Camera Input & Toggles */}
          {snapshot.cameras.length > 0 && (
            <div className="space-y-1 pt-1">
              <label className="text-xs text-zinc-400">{t.cameraDevice}</label>
              <select
                value={snapshot.selectedCameraId ?? ''}
                onChange={(e) => void controller.switchCamera(e.target.value)}
                className="w-full rounded-lg border border-zinc-700/80 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100 outline-none focus:border-emerald-500"
              >
                {snapshot.cameras.map((cam) => (
                  <option key={cam.deviceId} value={cam.deviceId}>
                    {cam.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
            <label className="flex items-center gap-2 text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={snapshot.mirrored}
                onChange={(e) => controller.setMirrored(e.target.checked)}
                className="rounded accent-emerald-500"
              />
              {t.mirrorVideo}
            </label>
            <label className="flex items-center gap-2 text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={snapshot.swapHands}
                onChange={(e) => controller.setSwapHands(e.target.checked)}
                className="rounded accent-emerald-500"
              />
              {t.swapHandsLabel}
            </label>
            <label className="flex items-center gap-2 text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={snapshot.showLandmarks}
                onChange={(e) => controller.setShowLandmarks(e.target.checked)}
                className="rounded accent-emerald-500"
              />
              {t.showLandmarks}
            </label>
            <label className="flex items-center gap-2 text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={snapshot.airQuickBar}
                onChange={(e) => controller.setAirQuickBar(e.target.checked)}
                className="rounded accent-emerald-500"
              />
              {t.airQuickBarLabel}
            </label>
          </div>
        </CardContent>
      </Card>

      {/* Performance Recorder (IndexedDB) */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <Disc className="h-3.5 w-3.5 text-rose-400" />
              {t.recorderTitle}
            </span>
            {snapshot.isRecording && (
              <Badge variant="danger">
                <Circle className="h-2 w-2 fill-current animate-pulse" />
                REC
              </Badge>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2.5">
          <div className="flex gap-2">
            <Button
              size="sm"
              variant={snapshot.isRecording ? 'destructive' : 'outline'}
              className="flex-1"
              onClick={() =>
                snapshot.isRecording
                  ? void controller.stopRecording()
                  : controller.startRecording()
              }
            >
              {snapshot.isRecording ? (
                <>
                  <Square className="h-3.5 w-3.5 fill-current" />
                  {t.recordStop}
                </>
              ) : (
                <>
                  <Circle className="h-3.5 w-3.5 fill-rose-500 text-rose-500" />
                  {t.recordStart}
                </>
              )}
            </Button>
            <Button
              size="sm"
              variant={snapshot.loopEnabled ? 'default' : 'outline'}
              onClick={() => controller.setLoopEnabled(!snapshot.loopEnabled)}
              title={t.loopTake}
            >
              <Repeat className="h-3.5 w-3.5" />
            </Button>
            {snapshot.playingTakeIds.length > 0 && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => controller.stopPlayback()}
                title={t.stopAllTakes}
              >
                <Square className="h-3 w-3 fill-amber-400 text-amber-400" />
              </Button>
            )}
          </div>

          <div className="space-y-1.5 max-h-36 overflow-y-auto pr-0.5">
            {snapshot.takes.length === 0 ? (
              <p className="text-[11px] text-zinc-500">{t.noTakesYet}</p>
            ) : (
              snapshot.takes.map((take) => {
                const isPlaying = snapshot.playingTakeIds.includes(take.id);
                return (
                  <div
                    key={take.id}
                    className={`flex items-center justify-between rounded-lg border px-2.5 py-1.5 ${
                      isPlaying
                        ? 'border-emerald-500/50 bg-emerald-950/25'
                        : 'border-zinc-800 bg-zinc-950/70'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-zinc-200">{take.name}</p>
                      <p className="font-mono text-[10px] text-zinc-500">
                        {formatDuration(take.durationMs)} • {Math.ceil(take.events.length / 2)} notes
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() =>
                          isPlaying
                            ? controller.stopTake(take.id)
                            : void controller.playTake(take.id)
                        }
                        title={isPlaying ? t.playbackStop : t.playbackPlay}
                      >
                        {isPlaying ? (
                          <Square className="h-3.5 w-3.5 text-amber-400 fill-current" />
                        ) : (
                          <Play className="h-3.5 w-3.5 text-emerald-400 fill-current" />
                        )}
                      </Button>
                      {take.audioBlob && (
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={() => controller.exportTakeAudio(take.id)}
                          title={t.exportAudio}
                        >
                          <FileAudio className="h-3.5 w-3.5 text-emerald-400 hover:text-emerald-300" />
                        </Button>
                      )}
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => controller.exportTakeMidi(take.id)}
                        title={t.exportMidi}
                      >
                        <Music className="h-3.5 w-3.5 text-amber-400 hover:text-amber-300" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => controller.exportTakeJson(take.id)}
                        title={t.exportTake}
                      >
                        <Download className="h-3.5 w-3.5 text-zinc-400 hover:text-cyan-400" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => void controller.deleteTake(take.id)}
                        title={t.deleteTake}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-zinc-400 hover:text-rose-400" />
                      </Button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </CardContent>
      </Card>
      {/* Web MIDI Output (External DAW / Synth Bridge) */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <Cable className="h-3.5 w-3.5 text-amber-400" />
              {t.midiOutTitle}
            </span>
            {snapshot.selectedMidiOutputId && <Badge variant="success">MIDI</Badge>}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {snapshot.midiStatus === 'idle' && (
            <Button
              size="sm"
              variant="outline"
              className="w-full"
              onClick={() => void controller.scanMidiOutputs()}
            >
              <Cable className="h-3.5 w-3.5" />
              {t.midiOutConnect}
            </Button>
          )}
          {snapshot.midiStatus === 'unsupported' && (
            <p className="text-[11px] text-zinc-500">{t.midiOutUnsupported}</p>
          )}
          {snapshot.midiStatus === 'denied' && (
            <Button
              size="sm"
              variant="outline"
              className="w-full"
              onClick={() => void controller.scanMidiOutputs()}
            >
              {t.midiOutConnect}
            </Button>
          )}
          {snapshot.midiStatus === 'ready' && (
            <>
              <select
                value={snapshot.selectedMidiOutputId ?? ''}
                onChange={(e) => controller.selectMidiOutput(e.target.value || null)}
                className="w-full rounded-lg border border-zinc-700/80 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100 outline-none focus:border-emerald-500"
              >
                <option value="">{t.midiOutOff}</option>
                {snapshot.midiOutputs.map((out) => (
                  <option key={out.id} value={out.id}>
                    {out.name}
                  </option>
                ))}
              </select>
              {snapshot.midiOutputs.length === 0 && (
                <p className="text-[11px] text-zinc-500">{t.midiOutNone}</p>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

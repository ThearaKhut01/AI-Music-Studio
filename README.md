# AI Hand Music Studio Web

Real-time, hands-free air instrument studio running completely locally in Chrome and Microsoft Edge. Track both hands via webcam using MediaPipe Hand Landmarker, calibrate a personal virtual playing zone in free space, pinch thumb and index finger to play the **Air Piano** with real-time Tone.js Web Audio synthesis, and use your left hand for live musical controls.

## Features

- **4 Real-Time Air Instruments**:
  - **Air Piano**: Warm polyphonic FM electric-acoustic piano across any Root Key (`C–B`) and 5 scales (`Major 2-Oct`, `Major 1-Oct`, `Natural Minor`, `Pentatonic`, `Blues`), with optional **Diatonic Triad** one-pinch chord mode.
  - **Air Synth**: Fat sawtooth polyphonic lead/pad synth with real-time vertical hand height (`Y`) resonant low-pass filter sweep.
  - **Air Drums**: Two-hand 6-pad 2D spatial drum kit (`Hi-Hat`, `Open Hat`, `Clap`, `Kick`, `Snare`, `Tom`) — pinch with either right or left hand over any pad to strike.
  - **Air Bass**: Deep resonant monophonic/polyphonic bass mapped two octaves lower (`C2`–`B3`).
- **Live Audio Oscilloscope & Persistent Settings**: Real-time Web Audio waveform visualizer (`Tone.Waveform`) in the studio header and automatic IndexedDB persistence for calibration, instrument, scale, chord mode, audio settings, and language preference.
- **Hands-Free Air Playing**: Move your right index finger across the calibrated virtual playing zone; pinch thumb + index finger to trigger a note and release to stop it.
- **Scale-Normalized Gesture Recognition**: Pinch detection normalizes thumb-to-index distance by hand scale (palm/wrist reference) with Schmitt-trigger hysteresis and debounce, preventing jitter and working reliably across hand sizes and camera distances.
- **Two-Hand Tracking with GPU/CPU Fallback**: MediaPipe `@mediapipe/tasks-vision` `HandLandmarker` (`numHands: 2`) using locally bundled WASM assets, preferring GPU delegate and automatically falling back to CPU when WebGL acceleration is unavailable.
- **Interactive Air Calibration**: 2-corner guided air calibration (capture corners hands-free via right-hand pinch or via button) with persistence in IndexedDB.
- **Configurable Left-Hand Controls**: Switch the left hand between Sustain Pedal (pinch), Octave Shift (vertical height), Expression Volume (vertical height), or Off (in Air Drums mode, the left hand directly plays drum pads).
- **Studio Audio Chain, Tempo Delay & Metronome**: Polyphonic Tone.js instruments routed through a studio compressor, BPM-synced stereo `FeedbackDelay`, stereo reverb, master gain, limiter, live output meter, and built-in 60–180 BPM metronome with 4-beat visual indicator.
- **Hands-Free Air Quick-Bar & Legato Slide**: Lift your right index finger above the calibrated zone to pinch-switch between `PIANO`, `SYNTH`, `DRUMS`, `BASS`, and `CHORD` without touching the screen; switch Pinch Glide to **Legato Slide** to glide across notes while holding a pinch.
- **Multi-Track Loop Recorder & MIDI/Audio Export**: Record both timestamped note events and live Web Audio (`MediaRecorder` `.webm`/`.ogg`) audio blobs into IndexedDB, play back and loop multiple saved takes simultaneously (e.g. Air Drums + Air Bass while jamming Air Piano live), and export takes as **Standard MIDI (`.mid`)**, studio audio (`.webm`/`.ogg`), or `.json`.
- **Fullscreen Stage & Keyboard Shortcuts**: Expand the live camera stage to fullscreen for standing performances; optional shortcuts (`Space` = Record/Stop, `M` = Metronome, `1–4` = Switch Instruments, `Esc` = All Notes Off / Cancel Calibration).
- **Web MIDI Output (DAW / Hardware Synth Bridge)**: Route live air notes, drum hits (GM channel 10), and sustain pedal CC64 directly to Ableton Live, FL Studio, Logic Pro, or external MIDI hardware via Chrome/Edge Web MIDI API (`navigator.requestMIDIAccess`).
- **Installable Desktop Web App**: Includes a web app manifest (`public/manifest.json`) and studio icon (`public/favicon.svg`) for standalone Chrome/Edge installation.
- **Pinch Sensitivity Presets & Bilingual Gesture Guide**: Switch between `Tight`, `Balanced`, and `Easy` scale-normalized pinch thresholds in real time, and open the in-app English/Khmer Gesture Guide anytime.
- **Localization**: Instant English (`en`) and Khmer (`km`) UI language toggle.
- **Privacy First**: Zero backend and zero cloud video upload. All computer vision and audio processing run locally in your browser.

## Architecture

Independent, decoupled engines live under `src/engines/` and communicate through typed event buses (`TypedEventBus`), orchestrated outside React by `src/controllers/StudioController.ts`:

| Module | Responsibility |
| --- | --- |
| `src/engines/CameraEngine.ts` | Webcam stream lifecycle, device enumeration, graceful permission/hardware error handling |
| `src/engines/HandTrackingEngine.ts` | MediaPipe Hand Landmarker (`numHands: 2`), GPU-to-CPU fallback, mirrored coordinate normalization, FPS tracking |
| `src/engines/GestureEngine.ts` | Scale-invariant pinch detection, hysteresis & debounce, fingertip EMA smoothing, left-hand control extraction |
| `src/engines/SpatialMappingEngine.ts` | Calibrated virtual playing area, 2-corner calibration state machine, scale layouts, boundary hysteresis |
| `src/engines/AudioEngine.ts` | Web Audio / Tone.js autoplay unlock, master bus (compressor, reverb, gain, limiter, meter) |
| `src/engines/InstrumentEngine.ts` | Polyphonic Air Piano synthesis, sustain pedal voice tracking, guaranteed note release & cleanup |
| `src/engines/RecordingEngine.ts` | Timestamped note event recording, playback scheduling, IndexedDB persistence |
| `src/services/StorageService.ts` | IndexedDB persistence for calibration zones and recorded takes |

## Prerequisites

- **Node.js**: v20+ (tested on Node v26.15.0 / npm 11.21.3)
- **Browser**: Google Chrome or Microsoft Edge (desktop) with webcam access
- **Context**: `localhost` or `https://` (required by browser `getUserMedia` security policy)

## Installation & Setup

```bash
npm install
```

MediaPipe WASM binaries are automatically copied from `node_modules/@mediapipe/tasks-vision/wasm` to `public/mediapipe/wasm` before `dev` and `build` via `npm run sync:wasm`.

## Development

```bash
npm run dev
```

Open the local URL printed by Vite (default `http://localhost:5173`) in Chrome or Edge:

1. Click **Start Studio** to unlock Web Audio and grant webcam permission.
2. Raise your **right hand** into the green calibrated zone and move your index finger across the piano lanes.
3. **Pinch** thumb and index finger together to play the aimed note; release to stop it.
4. Click **Calibrate Play Zone** to customize the playing box to your reach (point to Top-Left and pinch, then point to Bottom-Right and pinch).
5. Use your **left hand** for sustain (pinch), octave shift, or expression volume.

## Testing & Verification

```bash
# TypeScript strict typecheck
npm run typecheck

# Isolated unit tests (GestureEngine & SpatialMappingEngine)
npm run test

# Production build
npm run build
```

## Deployment

Build static assets into `dist/`:

```bash
npm run build
```

Deploy `dist/` to any static HTTPS host (Cloudflare Pages, Vercel, Netlify, GitHub Pages, or Nginx). Ensure the site is served over **HTTPS** so browsers allow webcam access (`navigator.mediaDevices.getUserMedia`), and ensure `public/mediapipe/wasm/*` files are served with standard `application/wasm` MIME types.

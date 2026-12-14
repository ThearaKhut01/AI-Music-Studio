import { describe, expect, it } from 'vitest';
import { hitTestAirQuickBar } from '@/controllers/StudioController';
import {
  buildMidiNoteOffMessage,
  buildMidiNoteOnMessage,
  buildMidiSustainMessage,
} from '@/engines/MidiOutputEngine';
import { encodeTakeToMidi } from '@/utils/midiExporter';
import {
  computeHandScale,
  computePinchRatio,
  GestureEngine,
} from '../GestureEngine';
import {
  buildDiatonicTriad,
  buildPianoKeys,
  SpatialMappingEngine,
} from '../SpatialMappingEngine';
import type { HandSide, HandTrackingFrame, Landmark3D } from '../types';

function makeSyntheticHand(
  side: HandSide,
  centerX: number,
  centerY: number,
  scale: number,
  pinchRatioTarget: number,
): { side: HandSide; confidence: number; landmarks: Landmark3D[]; worldLandmarks: Landmark3D[] } {
  const landmarks: Landmark3D[] = Array.from({ length: 21 }, () => ({
    x: centerX,
    y: centerY,
    z: 0,
  }));

  // Wrist at bottom, middle MCP at distance `scale` above
  landmarks[0] = { x: centerX, y: centerY + scale * 0.5, z: 0 };
  landmarks[9] = { x: centerX, y: centerY - scale * 0.5, z: 0 };
  landmarks[5] = { x: centerX - scale * 0.35, y: centerY - scale * 0.4, z: 0 };
  landmarks[17] = { x: centerX + scale * 0.35, y: centerY - scale * 0.4, z: 0 };

  // Index tip at (centerX, centerY), thumb tip offset horizontally by pinchRatioTarget * scale
  landmarks[8] = { x: centerX, y: centerY, z: 0 };
  landmarks[4] = { x: centerX - pinchRatioTarget * scale, y: centerY, z: 0 };

  return {
    side,
    confidence: 0.98,
    landmarks,
    worldLandmarks: landmarks,
  };
}

function makeFrame(timestampMs: number, hands: HandTrackingFrame['hands']): HandTrackingFrame {
  return { timestampMs, fps: 30, delegate: 'GPU', hands };
}

describe('GestureEngine (scale-invariant pinch & hysteresis)', () => {
  it('produces identical pinch ratios across different hand scales', () => {
    const smallHand = makeSyntheticHand('Right', 0.5, 0.5, 0.12, 0.25);
    const largeHand = makeSyntheticHand('Right', 0.5, 0.5, 0.34, 0.25);

    expect(computeHandScale(smallHand.landmarks)).toBeCloseTo(0.12, 4);
    expect(computeHandScale(largeHand.landmarks)).toBeCloseTo(0.34, 4);
    expect(computePinchRatio(smallHand.landmarks).ratio).toBeCloseTo(0.25, 4);
    expect(computePinchRatio(largeHand.landmarks).ratio).toBeCloseTo(0.25, 4);
  });

  it('debounces pinch start and prevents jitter re-triggers with hysteresis', () => {
    const engine = new GestureEngine({
      pinchStartRatio: 0.3,
      pinchReleaseRatio: 0.45,
      debounceMs: 30,
      retriggerCooldownMs: 40,
    });

    let starts = 0;
    let ends = 0;
    engine.events.on('pinchStart', () => {
      starts++;
    });
    engine.events.on('pinchEnd', () => {
      ends++;
    });

    // Open hand
    engine.processFrame(makeFrame(0, [makeSyntheticHand('Right', 0.5, 0.5, 0.2, 0.7)]));
    expect(starts).toBe(0);

    // Brief 10ms dip (noise) -> should NOT trigger
    engine.processFrame(makeFrame(10, [makeSyntheticHand('Right', 0.5, 0.5, 0.2, 0.22)]));
    engine.processFrame(makeFrame(20, [makeSyntheticHand('Right', 0.5, 0.5, 0.2, 0.6)]));
    expect(starts).toBe(0);

    // Sustained pinch >= 30ms -> triggers once
    engine.processFrame(makeFrame(100, [makeSyntheticHand('Right', 0.5, 0.5, 0.2, 0.22)]));
    engine.processFrame(makeFrame(135, [makeSyntheticHand('Right', 0.5, 0.5, 0.2, 0.22)]));
    expect(starts).toBe(1);

    // Jitter between 0.28 and 0.38 (inside hysteresis band) -> must stay pinched
    engine.processFrame(makeFrame(160, [makeSyntheticHand('Right', 0.5, 0.5, 0.2, 0.38)]));
    engine.processFrame(makeFrame(185, [makeSyntheticHand('Right', 0.5, 0.5, 0.2, 0.26)]));
    expect(starts).toBe(1);
    expect(ends).toBe(0);

    // Clear release above 0.45 -> emits pinchEnd
    engine.processFrame(makeFrame(210, [makeSyntheticHand('Right', 0.5, 0.5, 0.2, 0.55)]));
    expect(ends).toBe(1);
  });

  it('reliably releases active pinch if hand disappears from frame', () => {
    const engine = new GestureEngine({ debounceMs: 0 });
    let ends = 0;
    engine.events.on('pinchEnd', () => {
      ends++;
    });

    engine.processFrame(makeFrame(0, [makeSyntheticHand('Right', 0.5, 0.5, 0.2, 0.2)]));
    engine.processFrame(makeFrame(20, []));
    expect(ends).toBe(1);
  });

  it('drives left-hand sustain and octave controls independently', () => {
    const engine = new GestureEngine({ debounceMs: 0 });
    const sustains: boolean[] = [];
    const octaves: number[] = [];

    engine.events.on('sustainChange', (s) => sustains.push(s));
    engine.events.on('octaveChange', (o) => octaves.push(o));

    engine.setLeftControlMode('sustain');
    engine.processFrame(makeFrame(0, [makeSyntheticHand('Left', 0.2, 0.5, 0.2, 0.2)]));
    engine.processFrame(makeFrame(40, [makeSyntheticHand('Left', 0.2, 0.5, 0.2, 0.6)]));
    expect(sustains).toEqual([true, false]);

    engine.setLeftControlMode('octave');
    engine.processFrame(makeFrame(80, [makeSyntheticHand('Left', 0.2, 0.2, 0.2, 0.6)]));
    expect(octaves[octaves.length - 1]).toBe(1);
  });

  it('applies pinch sensitivity presets while keeping scale normalization', () => {
    const engine = new GestureEngine();
    let starts = 0;
    engine.events.on('pinchStart', () => {
      starts++;
    });

    // At ratio 0.33, 'tight' (start 0.24) does not trigger
    engine.setSensitivityPreset('tight');
    engine.processFrame(makeFrame(0, [makeSyntheticHand('Right', 0.5, 0.5, 0.2, 0.33)]));
    engine.processFrame(makeFrame(50, [makeSyntheticHand('Right', 0.5, 0.5, 0.2, 0.33)]));
    expect(starts).toBe(0);

    // Switching to 'easy' (start 0.36) triggers cleanly at ratio 0.33
    engine.setSensitivityPreset('easy');
    engine.processFrame(makeFrame(100, [makeSyntheticHand('Right', 0.5, 0.5, 0.2, 0.33)]));
    engine.processFrame(makeFrame(130, [makeSyntheticHand('Right', 0.5, 0.5, 0.2, 0.33)]));
    expect(starts).toBe(1);
  });
});

describe('SpatialMappingEngine (calibration & key mapping)', () => {
  it('calibrates a 2-corner zone even if corners are given in reverse order', () => {
    const spatial = new SpatialMappingEngine();
    spatial.startCalibration();
    expect(spatial.getCalibrationStep()).toBe('top-left');

    const step1 = spatial.captureCalibrationPoint({ x: 0.8, y: 0.7 });
    expect(step1).toBeNull();
    expect(spatial.getCalibrationStep()).toBe('bottom-right');

    const box = spatial.captureCalibrationPoint({ x: 0.2, y: 0.3 });
    expect(box).not.toBeNull();
    expect(box?.left).toBeCloseTo(0.2, 4);
    expect(box?.right).toBeCloseTo(0.8, 4);
    expect(box?.top).toBeCloseTo(0.3, 4);
    expect(box?.bottom).toBeCloseTo(0.7, 4);
    expect(spatial.getCalibrationStep()).toBe('idle');
  });

  it('maps finger coordinates to piano keys and applies boundary hysteresis', () => {
    const spatial = new SpatialMappingEngine();
    spatial.setLayout('major-1oct'); // 8 keys: C4..C5
    spatial.setCalibrationBox({ left: 0.1, right: 0.9, top: 0.2, bottom: 0.8, updatedAt: 1 });

    // Outside zone
    expect(spatial.mapPoint({ x: 0.05, y: 0.5 }).insideZone).toBe(false);

    // Center of first key (C4): x = 0.1 + 0.0625 * 0.8 = 0.15
    const first = spatial.mapPoint({ x: 0.15, y: 0.5 });
    expect(first.insideZone).toBe(true);
    expect(first.hoveredKey?.noteName).toBe('C4');

    // Slightly past border into key 1 (within 8% hysteresis margin) -> stays on C4
    const edgeJitter = spatial.mapPoint({ x: 0.1 + (1.04 / 8) * 0.8, y: 0.5 });
    expect(edgeJitter.hoveredKey?.noteName).toBe('C4');

    // Clearly inside key 1 (D4) -> switches to D4
    const second = spatial.mapPoint({ x: 0.1 + (1.5 / 8) * 0.8, y: 0.5 });
    expect(second.hoveredKey?.noteName).toBe('D4');
  });

  it('transposes keys cleanly on octave shift, root key, and Air Bass range', () => {
    const base = buildPianoKeys('major-1oct', 0, 'air-piano', 'C');
    const up = buildPianoKeys('major-1oct', 1, 'air-piano', 'C');
    const bass = buildPianoKeys('major-1oct', 0, 'air-bass', 'C');
    const dMinor = buildPianoKeys('minor-2oct', 0, 'air-piano', 'D');
    expect(base[0].noteName).toBe('C4');
    expect(up[0].noteName).toBe('C5');
    expect(up[0].midi).toBe(base[0].midi + 12);
    expect(bass[0].noteName).toBe('C2');
    expect(bass[0].midi).toBe(base[0].midi - 24);
    expect(dMinor[0].noteName).toBe('D4');
    expect(dMinor[2].noteName).toBe('F4'); // minor 3rd
  });

  it('builds harmonious diatonic triads including octave wrap at top of strip', () => {
    const keys = buildPianoKeys('major-1oct', 0, 'air-piano', 'C');
    // Degree 0 -> C4, E4, G4
    const cMajorTriad = buildDiatonicTriad(keys, 0);
    expect(cMajorTriad.map((n) => n.noteName)).toEqual(['C4', 'E4', 'G4']);
    // Degree 1 -> D4, F4, A4 (D minor)
    const dMinorTriad = buildDiatonicTriad(keys, 1);
    expect(dMinorTriad.map((n) => n.noteName)).toEqual(['D4', 'F4', 'A4']);
  });

  it('maps 2D Air Drums 3x2 pad grid independently for right and left hands', () => {
    const spatial = new SpatialMappingEngine();
    spatial.setInstrument('air-drums');
    spatial.setCalibrationBox({ left: 0, right: 1, top: 0, bottom: 1, updatedAt: 1 });

    // Top-left -> HH-CLOSED, Bottom-center -> SNARE, Top-right -> CLAP
    const leftHand = spatial.mapPoint({ x: 0.15, y: 0.25 }, 'left');
    const rightHand = spatial.mapPoint({ x: 0.5, y: 0.75 }, 'right');
    const clap = spatial.mapPoint({ x: 0.85, y: 0.2 }, 'right');

    expect(leftHand.hoveredKey?.noteName).toBe('HH-CLOSED');
    expect(rightHand.hoveredKey?.noteName).toBe('SNARE');
    expect(clap.hoveredKey?.noteName).toBe('CLAP');
  });

  it('hit-tests hands-free Air Quick-Bar slots above the calibrated zone', () => {
    const box = { left: 0.1, right: 0.9, top: 0.25, bottom: 0.8, updatedAt: 1 };
    // Inside play zone -> null
    expect(hitTestAirQuickBar({ x: 0.5, y: 0.5 }, box)).toBeNull();
    // Above play zone, leftmost slot -> air-piano; rightmost slot -> chord-toggle
    expect(hitTestAirQuickBar({ x: 0.15, y: 0.18 }, box)).toBe('air-piano');
    expect(hitTestAirQuickBar({ x: 0.85, y: 0.18 }, box)).toBe('chord-toggle');
  });
});

describe('encodeTakeToMidi (SMF Type 0)', () => {
  it('encodes valid MThd/MTrk header, melodic notes, and end-of-track marker', () => {
    const bytes = encodeTakeToMidi(
      {
        id: 't1',
        name: 'Test Piano',
        createdAt: 1,
        durationMs: 500,
        instrument: 'air-piano',
        events: [
          { type: 'noteOn', note: 'C4', midi: 60, velocity: 0.8, timeOffsetMs: 0 },
          { type: 'noteOff', note: 'C4', midi: 60, velocity: 0, timeOffsetMs: 250 },
        ],
      },
      120,
    );

    // Header starts with ASCII "MThd"
    expect(String.fromCharCode(...bytes.slice(0, 4))).toBe('MThd');
    // Track chunk starts at offset 14 with ASCII "MTrk"
    expect(String.fromCharCode(...bytes.slice(14, 18))).toBe('MTrk');
    // Ends with FF 2F 00 (End of Track)
    expect(Array.from(bytes.slice(-3))).toEqual([0xff, 0x2f, 0x00]);
  });

  it('routes Air Drums hits to General MIDI channel 10 (status 0x99)', () => {
    const bytes = encodeTakeToMidi(
      {
        id: 't2',
        name: 'Test Drums',
        createdAt: 1,
        durationMs: 300,
        instrument: 'air-drums',
        events: [{ type: 'noteOn', note: 'KICK', midi: 36, velocity: 0.9, timeOffsetMs: 10 }],
      },
      120,
    );
    expect(bytes.includes(0x99)).toBe(true);
    expect(bytes.includes(0x89)).toBe(true);
  });
});

describe('MidiOutputEngine message builders', () => {
  it('formats Note On, Note Off, and CC64 Sustain messages cleanly', () => {
    expect(buildMidiNoteOnMessage(0, 60, 1)).toEqual([0x90, 60, 127]);
    expect(buildMidiNoteOnMessage(9, 36, 0.5)).toEqual([0x99, 36, 64]);
    expect(buildMidiNoteOffMessage(0, 60)).toEqual([0x80, 60, 0]);
    expect(buildMidiSustainMessage(0, true)).toEqual([0xb0, 64, 127]);
    expect(buildMidiSustainMessage(0, false)).toEqual([0xb0, 64, 0]);
  });
});

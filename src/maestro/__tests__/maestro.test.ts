import { describe, expect, it } from 'vitest';
import type { HandTrackingFrame, Landmark3D } from '@/engines/types';
import {
  heightToDynamicMarking,
  MaestroKinematicsEngine,
  speedToTargetBpm,
} from '../MaestroKinematicsEngine';
import { CLASSICAL_SCORES } from '../scores';

function makeHand(side: 'Right' | 'Left', x: number, y: number) {
  const landmarks: Landmark3D[] = Array.from({ length: 21 }, () => ({ x, y, z: 0 }));
  landmarks[0] = { x, y: y + 0.1, z: 0 };
  landmarks[5] = { x, y: y + 0.04, z: 0 };
  landmarks[8] = { x, y, z: 0 };
  landmarks[9] = { x, y: y + 0.02, z: 0 };
  return { side, confidence: 0.98, landmarks, worldLandmarks: landmarks };
}

function makeFrame(timestampMs: number, hands: HandTrackingFrame['hands']): HandTrackingFrame {
  return { timestampMs, fps: 30, delegate: 'GPU', hands };
}

describe('Virtual Maestro kinematics & scores', () => {
  it('maps left-hand height to dynamic markings pp..ff', () => {
    expect(heightToDynamicMarking(0.1)).toBe('pp');
    expect(heightToDynamicMarking(0.3)).toBe('p');
    expect(heightToDynamicMarking(0.5)).toBe('mf');
    expect(heightToDynamicMarking(0.75)).toBe('f');
    expect(heightToDynamicMarking(0.95)).toBe('ff');
  });

  it('scales BPM monotonically with right-hand conducting speed', () => {
    const slow = speedToTargetBpm(0.1, 112);
    const medium = speedToTargetBpm(0.5, 112);
    const fast = speedToTargetBpm(1.2, 112);
    expect(slow).toBeLessThan(medium);
    expect(medium).toBeLessThan(fast);
  });

  it('detects downward-to-upward ictus and auto-pauses after >1.5s stillness', () => {
    const engine = new MaestroKinematicsEngine();
    engine.setBaseBpm(112);

    // Downward sweep
    engine.processFrame(makeFrame(0, [makeHand('Right', 0.6, 0.3)]));
    engine.processFrame(makeFrame(50, [makeHand('Right', 0.6, 0.45)]));
    engine.processFrame(makeFrame(100, [makeHand('Right', 0.6, 0.62)]));
    // Upward rebound -> ictus!
    const ictusFrame = engine.processFrame(makeFrame(150, [makeHand('Right', 0.6, 0.54)]));
    expect(ictusFrame.isConducting).toBe(true);
    expect(ictusFrame.ictusTriggered).toBe(true);

    // Hold completely still for 1.7 seconds -> auto-pause
    const stillFrame = engine.processFrame(makeFrame(1900, [makeHand('Right', 0.6, 0.54)]));
    expect(stillFrame.isConducting).toBe(false);
    expect(stillFrame.stillnessMs).toBeGreaterThan(1500);
  });

  it('includes 3 valid public-domain classical scores with 4/4 and 3/4 time signatures', () => {
    expect(CLASSICAL_SCORES.length).toBeGreaterThanOrEqual(3);
    const signatures = new Set(CLASSICAL_SCORES.map((s) => s.timeSignature));
    expect(signatures.has('4/4')).toBe(true);
    expect(signatures.has('3/4')).toBe(true);
    for (const s of CLASSICAL_SCORES) {
      expect(s.steps.length).toBeGreaterThan(10);
    }
  });
});

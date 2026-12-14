import type { HandTrackingFrame, Vec2 } from '@/engines/types';

export type DynamicMarking = 'pp' | 'p' | 'mf' | 'f' | 'ff';

export interface BatonTrailPoint {
  x: number;
  y: number;
  timestampMs: number;
  isIctus: boolean;
}

export interface MaestroKinematicsState {
  rightDetected: boolean;
  leftDetected: boolean;
  batonBase: Vec2 | null;
  batonTip: Vec2 | null;
  leftCenter: Vec2 | null;
  trail: BatonTrailPoint[];
  /** Current smoothed tempo in BPM (55..190). */
  bpm: number;
  /** True while right hand is actively conducting; false after >1.5s stillness. */
  isConducting: boolean;
  /** True on the exact frame a downward ictus/downbeat is detected. */
  ictusTriggered: boolean;
  /** Left hand normalized expression (0..1). */
  dynamicsNormalized: number;
  dynamicMarking: DynamicMarking;
  /** Milliseconds since last significant right-hand motion. */
  stillnessMs: number;
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

export function heightToDynamicMarking(norm: number): DynamicMarking {
  if (norm < 0.22) return 'pp';
  if (norm < 0.42) return 'p';
  if (norm < 0.64) return 'mf';
  if (norm < 0.84) return 'f';
  return 'ff';
}

/**
 * Maps right-hand conducting speed (normalized screen units / sec) into a smooth BPM
 * centered around the piece's base BPM.
 */
export function speedToTargetBpm(speedUnitsPerSec: number, baseBpm: number): number {
  // Typical gentle conducting speed ~ 0.35..0.55 units/sec -> ~1.0x baseBpm
  // Slow adagio ~ 0.12 -> ~0.62x; fiery presto ~ 1.4+ -> ~1.55x
  const factor = clamp(0.58 + speedUnitsPerSec * 0.78, 0.52, 1.6);
  return clamp(Math.round(baseBpm * factor), 52, 195);
}

const WRIST = 0;
const INDEX_MCP = 5;
const INDEX_TIP = 8;
const MIDDLE_MCP = 9;

export class MaestroKinematicsEngine {
  private baseBpm = 112;
  private currentBpm = 112;
  private smoothedSpeed = 0.45;
  private smoothedDynamics = 0.62;

  private prevRightTip: Vec2 | null = null;
  private prevTimestampMs = 0;
  private prevVy = 0;
  private lastIctusMs = -Infinity;
  private lastMotionMs = -Infinity;
  private isConducting = false;

  private trail: BatonTrailPoint[] = [];
  private readonly trailMaxAgeMs = 750;
  private readonly stillnessTimeoutMs = 1500;
  private readonly motionThreshold = 0.065; // normalized units/sec

  setBaseBpm(bpm: number): void {
    this.baseBpm = bpm;
    this.currentBpm = bpm;
  }

  reset(): void {
    this.currentBpm = this.baseBpm;
    this.smoothedSpeed = 0.45;
    this.prevRightTip = null;
    this.prevTimestampMs = 0;
    this.prevVy = 0;
    this.lastIctusMs = -Infinity;
    this.lastMotionMs = -Infinity;
    this.isConducting = false;
    this.trail = [];
  }

  processFrame(frame: HandTrackingFrame): MaestroKinematicsState {
    const now = frame.timestampMs;
    const rightHand = frame.hands.find((h) => h.side === 'Right') ?? null;
    const leftHand = frame.hands.find((h) => h.side === 'Left') ?? null;

    let batonBase: Vec2 | null = null;
    let batonTip: Vec2 | null = null;
    let ictusTriggered = false;

    if (rightHand && rightHand.landmarks.length >= 21) {
      const mcp = rightHand.landmarks[INDEX_MCP];
      const tip = rightHand.landmarks[INDEX_TIP];
      batonBase = { x: tip.x, y: tip.y };

      // Extend a virtual conductor's baton along the pointing vector from MCP -> Tip
      const dxDir = tip.x - mcp.x;
      const dyDir = tip.y - mcp.y;
      const len = Math.hypot(dxDir, dyDir) || 0.001;
      const batonLength = 0.14;
      batonTip = {
        x: clamp(tip.x + (dxDir / len) * batonLength, 0, 1),
        y: clamp(tip.y + (dyDir / len) * batonLength, 0, 1),
      };

      if (this.prevRightTip && this.prevTimestampMs > 0) {
        const dtSec = Math.max((now - this.prevTimestampMs) / 1000, 0.008);
        const vx = (batonTip.x - this.prevRightTip.x) / dtSec;
        const vy = (batonTip.y - this.prevRightTip.y) / dtSec;
        const speed = Math.hypot(vx, vy);

        // Ictus (downbeat) detection: downward motion (vy > 0.25) reversing upward (vy < -0.06)
        if (this.prevVy > 0.24 && vy < -0.05 && now - this.lastIctusMs > 240) {
          ictusTriggered = true;
          this.lastIctusMs = now;
        }
        this.prevVy = this.prevVy * 0.45 + vy * 0.55;

        if (speed >= this.motionThreshold) {
          this.lastMotionMs = now;
          this.isConducting = true;
          this.smoothedSpeed = this.smoothedSpeed * 0.86 + speed * 0.14;
          const targetBpm = speedToTargetBpm(this.smoothedSpeed, this.baseBpm);
          this.currentBpm = this.currentBpm * 0.9 + targetBpm * 0.1;
        }
      } else {
        this.lastMotionMs = now;
      }

      this.prevRightTip = batonTip;
      this.prevTimestampMs = now;

      this.trail.push({
        x: batonTip.x,
        y: batonTip.y,
        timestampMs: now,
        isIctus: ictusTriggered,
      });
    } else {
      this.prevRightTip = null;
      this.prevVy = 0;
    }

    // Prune old light-trail points
    this.trail = this.trail.filter((p) => now - p.timestampMs <= this.trailMaxAgeMs);

    // Check 1.5s stillness auto-pause
    const stillnessMs =
      this.lastMotionMs === -Infinity ? this.stillnessTimeoutMs : Math.max(0, now - this.lastMotionMs);
    if (stillnessMs > this.stillnessTimeoutMs) {
      this.isConducting = false;
    }

    // Left hand vertical height -> orchestral volume / dynamics (pp at bottom, ff at top)
    let leftCenter: Vec2 | null = null;
    if (leftHand && leftHand.landmarks.length >= 21) {
      const wrist = leftHand.landmarks[WRIST];
      const mid = leftHand.landmarks[MIDDLE_MCP];
      leftCenter = {
        x: (wrist.x + mid.x) / 2,
        y: (wrist.y + mid.y) / 2,
      };
      const rawHeight = clamp((0.86 - leftCenter.y) / 0.72, 0, 1);
      this.smoothedDynamics = this.smoothedDynamics * 0.82 + rawHeight * 0.18;
    }

    return {
      rightDetected: rightHand !== null,
      leftDetected: leftHand !== null,
      batonBase,
      batonTip,
      leftCenter,
      trail: [...this.trail],
      bpm: Math.round(this.currentBpm),
      isConducting: this.isConducting,
      ictusTriggered,
      dynamicsNormalized: this.smoothedDynamics,
      dynamicMarking: heightToDynamicMarking(this.smoothedDynamics),
      stillnessMs,
    };
  }
}

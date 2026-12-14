import type { Vec2 } from '@/engines/types';

export interface BlurBoxRect {
  id: string;
  /** Normalized [0..1] screen coordinates */
  left: number;
  top: number;
  width: number;
  height: number;
  tiltDeg: number;
  blurPx: number;
}

export interface CubeTransform {
  x: number;
  y: number;
  z: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  scale: number;
}

export const INITIAL_CUBE_TRANSFORM: CubeTransform = {
  x: 0,
  y: 0,
  z: 0,
  rotX: 0.35,
  rotY: 0.55,
  rotZ: 0,
  scale: 1.25,
};

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Computes a frosted blur box rectangle spanning two fingertip points in normalized [0..1] space.
 */
export function computeBlurBoxFromTwoPoints(
  a: Vec2,
  b: Vec2,
  blurPx: number,
  id = 'live-blur-box',
): BlurBoxRect {
  const minX = clamp(Math.min(a.x, b.x), 0, 1);
  const maxX = clamp(Math.max(a.x, b.x), 0, 1);
  const minY = clamp(Math.min(a.y, b.y), 0, 1);
  const maxY = clamp(Math.max(a.y, b.y), 0, 1);

  const width = Math.max(0.08, maxX - minX);
  const height = Math.max(0.08, maxY - minY);

  // Compute gentle perspective tilt from hand vector angle
  const leftPt = a.x <= b.x ? a : b;
  const rightPt = a.x <= b.x ? b : a;
  const angleRad = Math.atan2(rightPt.y - leftPt.y, Math.max(0.05, rightPt.x - leftPt.x));
  const tiltDeg = clamp((angleRad * 180) / Math.PI, -28, 28);

  return {
    id,
    left: clamp(minX, 0, 1 - width),
    top: clamp(minY, 0, 1 - height),
    width,
    height,
    tiltDeg,
    blurPx: clamp(blurPx, 2, 48),
  };
}

/**
 * Smoothly updates a Three.js 3D glass cube transform from two-hand pinch gestures:
 * - Both hands pinching: move to midpoint, scale by hand separation, roll by hand tilt.
 * - Right hand pinching: grab & drag in 3D space + gentle rotation from position.
 * - Left hand pinching: rotate cube smoothly in place.
 * - Neither pinching: gentle ambient idle spin.
 */
export function updateCubeTransformFromHands(
  current: CubeTransform,
  rightTip: Vec2 | null,
  rightPinching: boolean,
  leftTip: Vec2 | null,
  leftPinching: boolean,
  dtSec: number,
): CubeTransform {
  const safeDt = clamp(dtSec, 0.004, 0.1);
  const smooth = clamp(safeDt * 12, 0.08, 0.45);

  // Map normalized [0..1] screen coords to Three.js world space
  const toWorldX = (nx: number) => (nx - 0.5) * 6.4;
  const toWorldY = (ny: number) => -(ny - 0.5) * 3.6;

  if (rightTip && rightPinching && leftTip && leftPinching) {
    const midX = (rightTip.x + leftTip.x) / 2;
    const midY = (rightTip.y + leftTip.y) / 2;
    const dist = Math.hypot(rightTip.x - leftTip.x, rightTip.y - leftTip.y);
    const targetScale = clamp(0.45 + dist * 3.4, 0.45, 2.9);

    const leftPt = leftTip.x <= rightTip.x ? leftTip : rightTip;
    const rightPt = leftTip.x <= rightTip.x ? rightTip : leftTip;
    const targetRoll = -Math.atan2(rightPt.y - leftPt.y, Math.max(0.04, rightPt.x - leftPt.x));

    return {
      x: lerp(current.x, toWorldX(midX), smooth),
      y: lerp(current.y, toWorldY(midY), smooth),
      z: lerp(current.z, (targetScale - 1.2) * 0.4, smooth),
      rotX: lerp(current.rotX, (midY - 0.5) * 2.2, smooth),
      rotY: lerp(current.rotY, (midX - 0.5) * 2.6, smooth),
      rotZ: lerp(current.rotZ, targetRoll, smooth),
      scale: lerp(current.scale, targetScale, smooth),
    };
  }

  if (rightTip && rightPinching) {
    const targetX = toWorldX(rightTip.x);
    const targetY = toWorldY(rightTip.y);
    return {
      ...current,
      x: lerp(current.x, targetX, smooth),
      y: lerp(current.y, targetY, smooth),
      rotY: current.rotY + (targetX - current.x) * 0.45,
      rotX: current.rotX - (targetY - current.y) * 0.45,
    };
  }

  if (leftTip && leftPinching) {
    const targetRotY = (leftTip.x - 0.5) * Math.PI * 2.4;
    const targetRotX = (leftTip.y - 0.5) * Math.PI * 2.0;
    return {
      ...current,
      rotX: lerp(current.rotX, targetRotX, smooth),
      rotY: lerp(current.rotY, targetRotY, smooth),
    };
  }

  // Idle ambient float
  return {
    ...current,
    rotY: current.rotY + safeDt * 0.45,
    rotX: current.rotX + safeDt * 0.2,
  };
}

import { describe, expect, it } from 'vitest';
import {
  computeBlurBoxFromTwoPoints,
  INITIAL_CUBE_TRANSFORM,
  updateCubeTransformFromHands,
} from '../spatialBoxMath';

describe('spatialBoxMath (3D Glass Cube & Frosted Blur Box)', () => {
  it('computes a valid frosted blur box from two hand points regardless of order', () => {
    const box = computeBlurBoxFromTwoPoints({ x: 0.75, y: 0.7 }, { x: 0.25, y: 0.3 }, 18);
    expect(box.left).toBeCloseTo(0.25, 4);
    expect(box.top).toBeCloseTo(0.3, 4);
    expect(box.width).toBeCloseTo(0.5, 4);
    expect(box.height).toBeCloseTo(0.4, 4);
    expect(box.blurPx).toBe(18);
  });

  it('scales up the 3D cube when both hands pinch far apart vs close together', () => {
    const close = updateCubeTransformFromHands(
      INITIAL_CUBE_TRANSFORM,
      { x: 0.55, y: 0.5 },
      true,
      { x: 0.45, y: 0.5 },
      true,
      0.033,
    );
    const wide = updateCubeTransformFromHands(
      INITIAL_CUBE_TRANSFORM,
      { x: 0.85, y: 0.5 },
      true,
      { x: 0.15, y: 0.5 },
      true,
      0.033,
    );
    expect(wide.scale).toBeGreaterThan(close.scale);
  });

  it('drags the 3D cube toward the right hand when right hand pinches alone', () => {
    const moved = updateCubeTransformFromHands(
      INITIAL_CUBE_TRANSFORM,
      { x: 0.85, y: 0.2 },
      true,
      null,
      false,
      0.033,
    );
    expect(moved.x).toBeGreaterThan(INITIAL_CUBE_TRANSFORM.x);
    expect(moved.y).toBeGreaterThan(INITIAL_CUBE_TRANSFORM.y);
  });
});

import { AXES, otherAxes, type Box } from '../model/boards';
import type { Axis, Vec3 } from '../model/types';

/** Floor level: boards cannot go below it. */
export const FLOOR = 0;

function overlaps(a: Box, b: Box, axis: Axis, tolerance: number): boolean {
  return a.min[axis] <= b.max[axis] + tolerance && b.min[axis] <= a.max[axis] + tolerance;
}

/** Boxes touching or overlapping, give or take `tolerance` on every axis. */
const near = (a: Box, b: Box, tolerance: number) => AXES.every((axis) => overlaps(a, b, axis, tolerance));

/** Smallest of the candidate shifts within `threshold`, or 0. */
function closest(candidates: number[], threshold: number): number {
  let best = 0;
  let bestAbs = threshold;
  for (const candidate of candidates) {
    const abs = Math.abs(candidate);
    if (abs <= bestAbs) {
      best = candidate;
      bestAbs = abs;
    }
  }
  return best;
}

/**
 * Magnetic shift for a moving box: on each axis, sticks its faces against the faces of nearby boxes
 * (face to face), or aligns them (flush edges), whichever is closer.
 */
export function snapMove(moving: Box, others: Box[], threshold: number): Vec3 {
  const shift = { x: 0, y: 0, z: 0 };
  const neighbours = others.filter((other) => near(moving, other, threshold));
  for (const axis of AXES) {
    const candidates = neighbours.flatMap((o) => [
      o.max[axis] - moving.min[axis],
      o.min[axis] - moving.max[axis],
      o.min[axis] - moving.min[axis],
      o.max[axis] - moving.max[axis],
    ]);
    if (axis === 'y') candidates.push(FLOOR - moving.min.y);
    shift[axis] = closest(candidates, threshold);
  }
  shift.y = Math.max(shift.y, FLOOR - moving.min.y);
  return shift;
}

/** Magnetic position for a face being extruded along `axis`: snaps to the faces of nearby boxes. */
export function snapFace(coordinate: number, box: Box, axis: Axis, others: Box[], threshold: number): number {
  const [a, b] = otherAxes(axis);
  const candidates = others
    .filter((o) => overlaps(box, o, a, threshold) && overlaps(box, o, b, threshold))
    .flatMap((o) => [o.min[axis] - coordinate, o.max[axis] - coordinate]);
  if (axis === 'y') candidates.push(FLOOR - coordinate);
  return coordinate + closest(candidates, threshold);
}

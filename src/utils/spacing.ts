import { AXES, otherAxes, type Box } from '../model/boards';
import type { Axis, Vec3 } from '../model/types';

/** Distances (mm) below which two faces touch, or an edge is flush. */
const TOLERANCE = 0.5;

/** Distance from the selection to something around it, measured along `axis` between two points. */
export interface Spacing {
  axis: Axis;
  value: number;
  from: Vec3;
  to: Vec3;
  /** Way the selection moves along `axis` when `value` grows. */
  direction: 1 | -1;
}

/** Length shared by the two boxes along `axis` (negative when apart). */
const overlap = (a: Box, b: Box, axis: Axis) =>
  Math.min(a.max[axis], b.max[axis]) - Math.max(a.min[axis], b.min[axis]);

/** Middle of the part shared by the two boxes along `axis`. */
const sharedMiddle = (a: Box, b: Box, axis: Axis) =>
  (Math.max(a.min[axis], b.min[axis]) + Math.min(a.max[axis], b.max[axis])) / 2;

/** Point in the middle of the part shared by `a` and `b`, with the given coordinates set. */
function pointBetween(a: Box, b: Box, set: Partial<Vec3>): Vec3 {
  const point = { x: sharedMiddle(a, b, 'x'), y: sharedMiddle(a, b, 'y'), z: sharedMiddle(a, b, 'z') };
  return Object.assign(point, set);
}

/**
 * Spacings of the selection box `box` with the boxes around it:
 * - the gap to the closest box facing each of its faces (boxes touching it aside);
 * - for each box touching it in a T joint (whichever is the larger), the distances between their edges.
 *   None when an edge is flush (an L joint), nor for an offset a third box fills exactly (a board
 *   butting there: the offset is only its thickness).
 */
export function spacings(box: Box, others: Box[]): Spacing[] {
  const result: Spacing[] = [];
  for (const axis of AXES) {
    const across = otherAxes(axis);
    const facing = others.filter((o) => across.every((a) => overlap(box, o, a) > TOLERANCE));
    for (const side of [1, -1] as const) {
      const face = side > 0 ? box.max[axis] : box.min[axis];
      const gaps = facing.map((o) => ({ o, gap: side > 0 ? o.min[axis] - face : face - o.max[axis] }));
      // The closest box facing this face, apart from the ones touching it.
      const apart = gaps.filter(({ gap }) => gap > TOLERANCE).sort((a, b) => a.gap - b.gap)[0];
      if (apart) {
        result.push({
          axis,
          value: apart.gap,
          from: pointBetween(box, apart.o, { [axis]: face }),
          to: pointBetween(box, apart.o, { [axis]: side > 0 ? apart.o.min[axis] : apart.o.max[axis] }),
          direction: side > 0 ? -1 : 1,
        });
      }
      // Touching boxes (a T joint, either way round): distances between the edges, in the joint plane.
      for (const { o } of gaps.filter(({ gap }) => Math.abs(gap) <= TOLERANCE)) {
        for (const edgeAxis of across) {
          const at = { [axis]: face };
          /** True when another box at the joint fills the strip exactly: the offset is only its thickness. */
          const filled = (a: number, b: number) =>
            others.some(
              (c) =>
                c !== o &&
                Math.abs(c.min[edgeAxis] - Math.min(a, b)) <= TOLERANCE &&
                Math.abs(c.max[edgeAxis] - Math.max(a, b)) <= TOLERANCE &&
                c.min[axis] - TOLERANCE <= face &&
                face <= c.max[axis] + TOLERANCE,
            );
          const fromMin = box.min[edgeAxis] - o.min[edgeAxis];
          const fromMax = o.max[edgeAxis] - box.max[edgeAxis];
          // Flush on one side: the board butts at an end (an L joint), the other offset is only a size.
          if (Math.abs(fromMin) <= TOLERANCE || Math.abs(fromMax) <= TOLERANCE) continue;
          if (!filled(o.min[edgeAxis], box.min[edgeAxis])) {
            result.push({
              axis: edgeAxis,
              value: Math.abs(fromMin),
              from: pointBetween(box, o, { ...at, [edgeAxis]: o.min[edgeAxis] }),
              to: pointBetween(box, o, { ...at, [edgeAxis]: box.min[edgeAxis] }),
              direction: fromMin > 0 ? 1 : -1,
            });
          }
          if (!filled(o.max[edgeAxis], box.max[edgeAxis])) {
            result.push({
              axis: edgeAxis,
              value: Math.abs(fromMax),
              from: pointBetween(box, o, { ...at, [edgeAxis]: box.max[edgeAxis] }),
              to: pointBetween(box, o, { ...at, [edgeAxis]: o.max[edgeAxis] }),
              direction: fromMax > 0 ? -1 : 1,
            });
          }
        }
      }
    }
  }
  // Boxes in line give the same distance twice: keep one.
  return result.filter(
    (s, i) =>
      result.findIndex((o) => o.axis === s.axis && o.direction === s.direction && o.value === s.value) === i,
  );
}

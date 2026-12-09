import polygonClipping, { type MultiPolygon, type Polygon } from 'polygon-clipping';
import { widthAxis, type Box } from './boards';
import type { Axis, Board, Cutout, Point2, Ring } from './types';

const CIRCLE_SEGMENTS = 32;

function rectangle(u0: number, v0: number, u1: number, v1: number): Polygon {
  return [
    [
      [u0, v0],
      [u1, v0],
      [u1, v1],
      [u0, v1],
    ],
  ];
}

const rect = (board: Pick<Board, 'length' | 'width'>) => rectangle(0, 0, board.length, board.width);

/** polygon-clipping repeats the first point at the end of each ring: drop it. */
function open(result: MultiPolygon): Cutout[] {
  return result.map((polygon) => polygon.map((ring) => ring.slice(0, -1)));
}

/** Adds a drawn shape (any shape, even crossing itself or the board outline) to the cutouts. */
export function addShape(board: Pick<Board, 'length' | 'width'>, cutouts: Cutout[], ring: Ring): Cutout[] {
  if (ring.length < 3) return cutouts;
  return open(polygonClipping.intersection(polygonClipping.union([ring], cutouts), rect(board)));
}

export function eraseShape(cutouts: Cutout[], ring: Ring): Cutout[] {
  return cutouts.length ? open(polygonClipping.difference(cutouts, [ring])) : cutouts;
}

/** Wood left once the cutouts are removed, clipped to the current board size. */
export function solidRegions(board: Board): Cutout[] {
  return board.cutouts.length ? open(polygonClipping.difference(rect(board), board.cutouts)) : [rect(board)];
}

function ringArea(ring: Ring): number {
  let sum = 0;
  ring.forEach(([x1, y1], i) => {
    const [x2, y2] = ring[(i + 1) % ring.length];
    sum += x1 * y2 - x2 * y1;
  });
  return Math.abs(sum) / 2;
}

function ringPerimeter(ring: Ring): number {
  return ring.reduce((sum, p, i) => sum + distance(p, ring[(i + 1) % ring.length]), 0);
}

function stats(polygons: Cutout[]): { area: number; perimeter: number } {
  let area = 0;
  let perimeter = 0;
  for (const [outer, ...islands] of polygons) {
    area += ringArea(outer) - islands.reduce((sum, ring) => sum + ringArea(ring), 0);
    perimeter += [outer, ...islands].reduce((sum, ring) => sum + ringPerimeter(ring), 0);
  }
  return { area, perimeter };
}

/** Area (mm²) of one face and length (mm) of every outline of the wood left. */
export const solidStats = (board: Board) => stats(solidRegions(board));

/** Width (mm) of the band along an edge used to measure how much of that edge is left. */
const EDGE_BAND = 1;

/**
 * Share (0 to 1) of a contact patch that is still wood on this board. The patch is a world box
 * flat along `axis`: on a large face it is measured as is, on an edge as a thin band along it.
 */
export function solidShare(board: Board, box: Box, axis: Axis): number {
  if (!board.cutouts.length) return 1;
  const range = (along: Axis, size: number): [number, number] => {
    if (along !== axis) return [box.min[along] - board.origin[along], box.max[along] - board.origin[along]];
    const atMin = box.min[along] - board.origin[along] < size / 2;
    return atMin ? [0, EDGE_BAND] : [size - EDGE_BAND, size];
  };
  const [u0, u1] = range(board.lengthAxis, board.length);
  const [v0, v1] = range(widthAxis(board), board.width);
  const total = (u1 - u0) * (v1 - v0);
  if (total <= 0) return 0;
  const left = open(polygonClipping.intersection(rectangle(u0, v0, u1, v1), solidRegions(board)));
  return stats(left).area / total;
}

export function distance([x1, y1]: Point2, [x2, y2]: Point2): number {
  return Math.hypot(x2 - x1, y2 - y1);
}

function insideRing([x, y]: Point2, ring: Ring): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Index of the cutout under the point, -1 when there is none. */
export function cutoutAt(cutouts: Cutout[], point: Point2): number {
  return cutouts.findIndex(
    ([outer, ...islands]) => insideRing(point, outer) && !islands.some((ring) => insideRing(point, ring)),
  );
}

/** Round-ended band between two points (a circle when they are the same). */
export function capsule(a: Point2, b: Point2, radius: number): Ring {
  const angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
  const half = CIRCLE_SEGMENTS / 2;
  const arc = (center: Point2, from: number): Ring =>
    Array.from({ length: half + 1 }, (_, i) => {
      const t = from + (Math.PI * i) / half;
      return [center[0] + radius * Math.cos(t), center[1] + radius * Math.sin(t)];
    });
  return [...arc(a, angle + Math.PI / 2), ...arc(b, angle - Math.PI / 2)];
}

/** Parts [from, to] of the line at `v`, along the length, that are still wood. */
export function solidSpans(board: Board, v: number): [number, number][] {
  if (!board.cutouts.length) return [[0, board.length]];
  const band = rectangle(0, v - EDGE_BAND / 2, board.length, v + EDGE_BAND / 2);
  return polygonClipping.intersection(band, solidRegions(board)).map(([outer]) => {
    const us = outer.map(([u]) => u);
    return [Math.min(...us), Math.max(...us)];
  });
}

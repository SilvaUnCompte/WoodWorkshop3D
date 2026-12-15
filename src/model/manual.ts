import { boardBox, boardThickness, otherAxes, type Box } from './boards';
import type { Joint } from './joints';
import type { Axis, Board, FastenerKind, Project } from './types';

/** Hardware mounted once the carcass is built (doors, drawers, adjustable shelves). */
export const MOUNTED_LAST: FastenerKind[] = ['hinge', 'drawerRunner', 'shelfPin'];

export interface AssemblyStep {
  board: Board;
  /** Joints between this board and the boards already assembled. */
  joints: Joint[];
}

/** Uprights (sides, partitions), then horizontals (shelves, top), then front and back panels. */
const ROLE_ORDER: Record<Axis, number> = { x: 0, y: 1, z: 2 };

/**
 * Order in which to assemble the boards, as a carpenter builds a carcass: start from the lowest
 * lying board, raise the uprights on it, add the horizontals from the bottom up, close with the
 * front and back panels, and mount what hangs on hinges, runners or shelf pins last. Each new
 * board is joined to what is already built.
 */
export function assemblyOrder(project: Project, joints: Joint[]): AssemblyStep[] {
  const placed = new Set<string>();
  const steps: AssemblyStep[] = [];
  const bottom = (b: Board) => boardBox(project, b).min.y;
  const lying = (b: Board) => (b.thicknessAxis === 'y' ? 0 : 1);
  const byPriority = (a: Board, b: Board) =>
    (placed.size ? ROLE_ORDER[a.thicknessAxis] - ROLE_ORDER[b.thicknessAxis] : lying(a) - lying(b)) ||
    bottom(a) - bottom(b) ||
    boardThickness(project, b) - boardThickness(project, a) ||
    b.length * b.width - a.length * a.width;
  const jointsWithPlaced = (board: Board, structural: boolean) =>
    joints.filter((j) => {
      const other = j.through.id === board.id ? j.into : j.into.id === board.id ? j.through : undefined;
      return other && placed.has(other.id) && (!structural || !MOUNTED_LAST.includes(j.kind));
    });

  while (placed.size < project.boards.length) {
    const remaining = project.boards.filter((b) => !placed.has(b.id)).sort(byPriority);
    const next =
      remaining.find((b) => jointsWithPlaced(b, true).length) ??
      remaining.find((b) => jointsWithPlaced(b, false).length) ??
      remaining[0];
    steps.push({ board: next, joints: jointsWithPlaced(next, false) });
    placed.add(next.id);
  }
  return steps;
}

/** Distance (mm) kept between the end of a joint and its first fastener. */
const END_MARGIN = 50;
const HINGE_END_MARGIN = 100;

/** Where to put the fasteners of a joint, measured on the board they go through. */
export interface FastenerLayout {
  board: Board;
  /** Fasteners line up along `along`, at `line` mm from the board edge across it. */
  lineAxis: Axis;
  line: number;
  along: Axis;
  /** Distances (mm) from the board edge along the line; empty for a runner (the whole line). */
  positions: number[];
}

/** Edges measurements start from: left, bottom and front. */
export const distanceFromEdge = (box: Box, axis: Axis, value: number) =>
  Math.round(axis === 'z' ? box.max.z - value : value - box.min[axis]);

/** Fasteners spread along the middle of the contact, away from its ends. */
export function fastenerLayout(project: Project, joint: Joint): FastenerLayout | undefined {
  if (!joint.fastener || !joint.count) return undefined;
  const { contact, through } = joint;
  const box = boardBox(project, through);
  const [u, v] = otherAxes(contact.axis);
  const size = (axis: Axis) => contact.max[axis] - contact.min[axis];
  const [along, lineAxis] = size(u) >= size(v) ? [u, v] : [v, u];
  const line = distanceFromEdge(box, lineAxis, (contact.min[lineAxis] + contact.max[lineAxis]) / 2);
  if (joint.kind === 'drawerRunner') return { board: through, lineAxis, line, along, positions: [] };
  const length = size(along);
  const margin = Math.min(joint.kind === 'hinge' ? HINGE_END_MARGIN : END_MARGIN, length / 4);
  const { count } = joint;
  const step = count > 1 ? (length - 2 * margin) / (count - 1) : 0;
  const positions = Array.from({ length: count }, (_, i) =>
    distanceFromEdge(box, along, contact.min[along] + (count > 1 ? margin + i * step : length / 2)),
  ).sort((a, b) => a - b);
  return { board: through, lineAxis, line, along, positions };
}

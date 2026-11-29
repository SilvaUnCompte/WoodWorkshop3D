import { boardBox, boardThickness } from './boards';
import type { Joint } from './joints';
import type { Board, FastenerKind, Project } from './types';

/** Hardware mounted once the carcass is built (doors, drawers, adjustable shelves). */
export const MOUNTED_LAST: FastenerKind[] = ['hinge', 'drawerRunner', 'shelfPin'];

export interface AssemblyStep {
  board: Board;
  /** Joints between this board and the boards already assembled. */
  joints: Joint[];
}

/**
 * Order in which to assemble the boards: structure first (thickest boards, from the bottom up,
 * lying boards first), thin panels such as backs after, and boards only held by hinges, runners or
 * shelf pins last. Each new board is joined to what is already built when possible.
 */
export function assemblyOrder(project: Project, joints: Joint[]): AssemblyStep[] {
  const placed = new Set<string>();
  const steps: AssemblyStep[] = [];
  const bottom = (b: Board) => boardBox(project, b).min.y;
  const lying = (b: Board) => (b.thicknessAxis === 'y' ? 0 : 1);
  const byPriority = (a: Board, b: Board) =>
    boardThickness(project, b) - boardThickness(project, a) ||
    bottom(a) - bottom(b) ||
    lying(a) - lying(b) ||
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

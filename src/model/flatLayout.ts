import { boardThickness } from './boards';
import type { Board, Project, Vec3 } from './types';

const GAP = 100;
const MIN_ROW_LENGTH = 2000;

export interface FlatPlacement {
  board: Board;
  /** Centre of the board lying flat (length along x, thickness along y, width along z). */
  center: Vec3;
  thickness: number;
}

/**
 * Lays every board flat on the floor, in rows, grouped by template (in the Preparation order)
 * and from the largest to the smallest.
 */
export function flatLayout(project: Project): FlatPlacement[] {
  const templateOrder = new Map(project.templates.map((t, index) => [t.id, index]));
  const boards = [...project.boards].sort(
    (a, b) =>
      templateOrder.get(a.templateId)! - templateOrder.get(b.templateId)! ||
      b.length * b.width - a.length * a.width,
  );
  const rowLength = Math.max(MIN_ROW_LENGTH, ...boards.map((b) => b.length));
  const placements: FlatPlacement[] = [];
  let x = 0;
  let z = 0;
  let rowDepth = 0;
  let previousTemplate: string | undefined;
  for (const board of boards) {
    const newGroup = previousTemplate !== undefined && board.templateId !== previousTemplate;
    if (x > 0 && (newGroup || x + board.length > rowLength)) {
      x = 0;
      z += rowDepth + GAP * (newGroup ? 3 : 1);
      rowDepth = 0;
    }
    const thickness = boardThickness(project, board);
    placements.push({
      board,
      center: { x: x + board.length / 2, y: thickness / 2, z: z + board.width / 2 },
      thickness,
    });
    x += board.length + GAP;
    rowDepth = Math.max(rowDepth, board.width);
    previousTemplate = board.templateId;
  }
  return placements;
}

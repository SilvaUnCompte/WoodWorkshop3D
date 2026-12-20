import { AXES, boardBox, findTemplate } from './boards';
import { withoutHiddenBoards } from './groups';
import type { Joint } from './joints';
import type { Project } from './types';

/** Interpenetration (mm) tolerated before two boards are said to overlap. */
const OVERLAP_TOLERANCE = 0.5;
const FLOOR_TOLERANCE = 0.5;

export interface Issue {
  level: 'error' | 'warning';
  /** Translation key under `issues.`, with the board names involved. */
  code: 'overlap' | 'floating' | 'uncheckedTemplate';
  boardIds: string[];
}

export function validate(project: Project, joints: Joint[]): Issue[] {
  const issues: Issue[] = [];
  const boxes = project.boards.map((board) => ({ board, box: boardBox(project, board) }));
  // Hidden boards are out of the way while editing: no overlap reported with them.
  const shown = new Set(withoutHiddenBoards(project).boards);
  const visibleBoxes = boxes.filter(({ board }) => shown.has(board));
  visibleBoxes.forEach((a, i) => {
    for (const b of visibleBoxes.slice(i + 1)) {
      const overlapping = AXES.every(
        (axis) =>
          Math.min(a.box.max[axis], b.box.max[axis]) - Math.max(a.box.min[axis], b.box.min[axis]) >
          OVERLAP_TOLERANCE,
      );
      if (overlapping) {
        issues.push({
          level: 'error',
          code: 'overlap',
          boardIds: [a.board.id, b.board.id],
        });
      }
    }
  });
  const joined = new Set(joints.flatMap((j) => [j.through.id, j.into.id]));
  for (const { board, box } of boxes) {
    if (box.min.y > FLOOR_TOLERANCE && !joined.has(board.id)) {
      issues.push({ level: 'warning', code: 'floating', boardIds: [board.id] });
    }
    if (!findTemplate(project, board.templateId)!.enabled) {
      issues.push({ level: 'warning', code: 'uncheckedTemplate', boardIds: [board.id] });
    }
  }
  return issues;
}

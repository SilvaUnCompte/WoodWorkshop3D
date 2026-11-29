import { AXES, boardBox, findTemplate, templateLabel } from './boards';
import type { Joint } from './joints';
import type { Project } from './types';

/** Interpenetration (mm) tolerated before two boards are said to overlap. */
const OVERLAP_TOLERANCE = 0.5;
const FLOOR_TOLERANCE = 0.5;

export interface Issue {
  level: 'error' | 'warning';
  message: string;
  boardIds: string[];
}

export function validate(project: Project, joints: Joint[]): Issue[] {
  const issues: Issue[] = [];
  const boxes = project.boards.map((board) => ({ board, box: boardBox(project, board) }));
  boxes.forEach((a, i) => {
    for (const b of boxes.slice(i + 1)) {
      const overlapping = AXES.every(
        (axis) =>
          Math.min(a.box.max[axis], b.box.max[axis]) - Math.max(a.box.min[axis], b.box.min[axis]) >
          OVERLAP_TOLERANCE,
      );
      if (overlapping) {
        issues.push({
          level: 'error',
          message: `${a.board.name} and ${b.board.name} overlap`,
          boardIds: [a.board.id, b.board.id],
        });
      }
    }
  });
  const joined = new Set(joints.flatMap((j) => [j.through.id, j.into.id]));
  for (const { board, box } of boxes) {
    if (box.min.y > FLOOR_TOLERANCE && !joined.has(board.id)) {
      issues.push({ level: 'warning', message: `${board.name} is floating`, boardIds: [board.id] });
    }
    const template = findTemplate(project, board.templateId)!;
    if (!template.enabled) {
      issues.push({
        level: 'warning',
        message: `${board.name} uses an unchecked board (${templateLabel(template)})`,
        boardIds: [board.id],
      });
    }
  }
  return issues;
}

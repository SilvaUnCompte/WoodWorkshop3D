import type { Axis, Board, BoardTemplate, Project, Vec3 } from './types';

export const AXES: readonly Axis[] = ['x', 'y', 'z'];
export const DEFAULT_LENGTH = 600;
export const DEFAULT_WIDTH = 300;
export const MIN_DIMENSION = 1;

export type Dimension = 'length' | 'width' | 'thickness';

export interface Box {
  min: Vec3;
  max: Vec3;
}

export const otherAxes = (axis: Axis): [Axis, Axis] => AXES.filter((a) => a !== axis) as [Axis, Axis];

export function widthAxis(board: Board): Axis {
  return AXES.find((a) => a !== board.thicknessAxis && a !== board.lengthAxis)!;
}

export function dimensionOn(board: Board, axis: Axis): Dimension {
  if (axis === board.thicknessAxis) return 'thickness';
  return axis === board.lengthAxis ? 'length' : 'width';
}

export const templateLabel = (template: BoardTemplate): string => `${template.name} ${template.thickness} mm`;

export function findTemplate(project: Project, id: string): BoardTemplate | undefined {
  return project.templates.find((t) => t.id === id);
}

export function findBoard(project: Project, id: string | undefined): Board | undefined {
  return id === undefined ? undefined : project.boards.find((b) => b.id === id);
}

export function boardThickness(project: Project, board: Board): number {
  return findTemplate(project, board.templateId)?.thickness ?? 1;
}

export function boardSize(board: Board, thickness: number): Vec3 {
  const size = { x: 0, y: 0, z: 0 };
  size[board.thicknessAxis] = thickness;
  size[board.lengthAxis] = board.length;
  size[widthAxis(board)] = board.width;
  return size;
}

export function boardBox(project: Project, board: Board): Box {
  const size = boardSize(board, boardThickness(project, board));
  const { origin } = board;
  return {
    min: { ...origin },
    max: { x: origin.x + size.x, y: origin.y + size.y, z: origin.z + size.z },
  };
}

export const boxCenter = (box: Box): Vec3 => ({
  x: (box.min.x + box.max.x) / 2,
  y: (box.min.y + box.max.y) / 2,
  z: (box.min.z + box.max.z) / 2,
});

/** Rectangle of one face of the box: `sign` picks the min or max side along `axis`. */
export function facePatch(box: Box, axis: Axis, sign: 1 | -1): Box {
  const coordinate = sign > 0 ? box.max[axis] : box.min[axis];
  return { min: { ...box.min, [axis]: coordinate }, max: { ...box.max, [axis]: coordinate } };
}

/** Resizes the board along `axis`. The face on the other side stays in place. */
export function resizeBoard(board: Board, axis: Axis, value: number, fromMin: boolean): void {
  const dimension = dimensionOn(board, axis);
  if (dimension === 'thickness') return;
  const clamped = Math.max(MIN_DIMENSION, value);
  if (fromMin) board.origin[axis] -= clamped - board[dimension];
  board[dimension] = clamped;
}

/** Quarter turn around `around`, keeping the board centre in place. */
export function rotateBoard(board: Board, around: Axis, thickness: number): void {
  const [a, b] = otherAxes(around);
  const swap = (axis: Axis): Axis => (axis === a ? b : axis === b ? a : axis);
  const before = boardSize(board, thickness);
  board.thicknessAxis = swap(board.thicknessAxis);
  board.lengthAxis = swap(board.lengthAxis);
  const after = boardSize(board, thickness);
  for (const axis of AXES) board.origin[axis] += (before[axis] - after[axis]) / 2;
}

export function nextBoardName(project: Project): string {
  const used = new Set(project.boards.map((b) => b.name));
  let index = project.boards.length + 1;
  while (used.has(`P${index}`)) index++;
  return `P${index}`;
}

/** New board lying flat on the floor (thickness along y). */
export function createBoard(project: Project, template: BoardTemplate, origin: Vec3): Board {
  return {
    id: crypto.randomUUID(),
    name: nextBoardName(project),
    templateId: template.id,
    length: DEFAULT_LENGTH,
    width: DEFAULT_WIDTH,
    origin,
    thicknessAxis: 'y',
    lengthAxis: 'x',
  };
}

export const boardsUsing = (project: Project, templateId: string): number =>
  project.boards.filter((b) => b.templateId === templateId).length;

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

/** Whether the face of `box` on the `side` of `axis` lies against one of `others`, sharing some area. */
export function faceTouches(box: Box, others: Box[], axis: Axis, side: 1 | -1, tolerance = 0.5): boolean {
  const face = side > 0 ? box.max[axis] : box.min[axis];
  return others.some(
    (other) =>
      Math.abs((side > 0 ? other.min[axis] : other.max[axis]) - face) <= tolerance &&
      otherAxes(axis).every(
        (a) => Math.min(box.max[a], other.max[a]) - Math.max(box.min[a], other.min[a]) > tolerance,
      ),
  );
}

/** Rounds to a tenth of a millimetre, to keep the scaled values readable. */
const roundMm = (value: number) => Math.round(value * 10) / 10;

/** Box around all the boards, undefined when there are none. */
export function boardsBox(project: Project, boards: readonly Board[]): Box | undefined {
  if (!boards.length) return undefined;
  const boxes = boards.map((b) => boardBox(project, b));
  const pick = (corner: 'min' | 'max', fn: (...values: number[]) => number): Vec3 => ({
    x: fn(...boxes.map((box) => box[corner].x)),
    y: fn(...boxes.map((box) => box[corner].y)),
    z: fn(...boxes.map((box) => box[corner].z)),
  });
  return { min: pick('min', Math.min), max: pick('max', Math.max) };
}

/**
 * Maps the board extent along `axis` from the range `from` to the range `to`.
 * A board whose thickness lies along `axis` keeps it and only moves.
 */
function stretchBoard(
  board: Board,
  axis: Axis,
  thickness: number,
  from: [number, number],
  to: [number, number],
): void {
  const scale = (to[1] - to[0]) / (from[1] - from[0]);
  const map = (coordinate: number) => roundMm(to[0] + (coordinate - from[0]) * scale);
  const dimension = dimensionOn(board, axis);
  const min = board.origin[axis];
  if (dimension === 'thickness') {
    board.origin[axis] = roundMm(map(min + thickness / 2) - thickness / 2);
    return;
  }
  const max = min + board[dimension];
  board.origin[axis] = map(min);
  board[dimension] = Math.max(MIN_DIMENSION, map(max) - map(min));
}

/** Resizes the box of the boards along `axis`, scaling them all. The face on the other side stays in place. */
export function resizeBoards(
  project: Project,
  boards: Board[],
  axis: Axis,
  size: number,
  fromMin: boolean,
): void {
  const box = boardsBox(project, boards);
  if (!box) return;
  const [min, max] = [box.min[axis], box.max[axis]];
  const clamped = Math.max(MIN_DIMENSION, size);
  const to: [number, number] = fromMin ? [max - clamped, max] : [min, min + clamped];
  for (const board of boards) stretchBoard(board, axis, boardThickness(project, board), [min, max], to);
}

/** Quarter turn around `around` of one board, about `pivot`. */
function rotateBoard(board: Board, around: Axis, thickness: number, pivot: Vec3): void {
  const [a, b] = otherAxes(around);
  const swap = (axis: Axis): Axis => (axis === a ? b : axis === b ? a : axis);
  const before = boardSize(board, thickness);
  const center = boxCenter({
    min: board.origin,
    max: { x: board.origin.x + before.x, y: board.origin.y + before.y, z: board.origin.z + before.z },
  });
  const turned = {
    ...center,
    [a]: pivot[a] - (center[b] - pivot[b]),
    [b]: pivot[b] + (center[a] - pivot[a]),
  };
  board.thicknessAxis = swap(board.thicknessAxis);
  board.lengthAxis = swap(board.lengthAxis);
  const after = boardSize(board, thickness);
  for (const axis of AXES) board.origin[axis] = turned[axis] - after[axis] / 2;
}

/** Quarter turn of the boards around `around`, keeping the centre of their box in place. */
export function rotateBoards(project: Project, boards: Board[], around: Axis): void {
  const box = boardsBox(project, boards);
  if (!box) return;
  const pivot = boxCenter(box);
  for (const board of boards) rotateBoard(board, around, boardThickness(project, board), pivot);
}

/** `prefix` followed by the first free number, starting after the count of names. */
export function nextName(prefix: string, names: string[]): string {
  const used = new Set(names);
  let index = names.length + 1;
  while (used.has(`${prefix}${index}`)) index++;
  return `${prefix}${index}`;
}

export const nextBoardName = (project: Project): string =>
  nextName(
    'P',
    project.boards.map((b) => b.name),
  );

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
    cutouts: [],
  };
}

export const boardsUsing = (project: Project, templateId: string): number =>
  project.boards.filter((b) => b.templateId === templateId).length;

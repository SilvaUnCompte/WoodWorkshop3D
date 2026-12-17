import { AXES, boardsBox, findBoard, nextBoardName, nextName } from './boards';
import type { Board, BoardGroup, Project, Vec3 } from './types';

/** Self-contained copy of a board or a group with everything in it (clipboard, duplication). */
export interface Subtree {
  rootId: string;
  boards: Board[];
  groups: BoardGroup[];
}

export function findGroup(project: Project, id: string | undefined): BoardGroup | undefined {
  return id === undefined ? undefined : project.groups.find((g) => g.id === id);
}

export const childGroups = (project: Project, parentId?: string): BoardGroup[] =>
  project.groups.filter((g) => g.parentId === parentId);

export const childBoards = (project: Project, groupId?: string): Board[] =>
  project.boards.filter((b) => b.groupId === groupId);

/** Group containing the board or group `id`, undefined at the root. */
export const parentOf = (project: Project, id: string): string | undefined =>
  findBoard(project, id)?.groupId ?? findGroup(project, id)?.parentId;

export const nodeExists = (project: Project, id: string | undefined): boolean =>
  !!findBoard(project, id) || !!findGroup(project, id);

/** The group and every group nested in it, at any depth. */
export function subtreeGroupIds(project: Project, groupId: string): Set<string> {
  const ids = new Set([groupId]);
  // A Set iteration also visits the ids added during the loop.
  for (const id of ids) for (const child of childGroups(project, id)) ids.add(child.id);
  return ids;
}

/** Boards a selection acts on: the board itself, or every board nested in the group. */
export function selectedBoards(project: Project, id: string | undefined): Board[] {
  const board = findBoard(project, id);
  if (board) return [board];
  if (!findGroup(project, id)) return [];
  const groups = subtreeGroupIds(project, id!);
  return project.boards.filter((b) => b.groupId !== undefined && groups.has(b.groupId));
}

/** Existing selected ids, without the ones inside another selected group (already covered by it). */
export function topSelection(project: Project, ids: string[]): string[] {
  const selected = new Set(ids);
  return ids.filter(
    (id) =>
      nodeExists(project, id) && !groupChain(project, parentOf(project, id)).some((g) => selected.has(g.id)),
  );
}

/** Boards of every selected board and group. */
export const selectionBoards = (project: Project, ids: string[]): Board[] =>
  topSelection(project, ids).flatMap((id) => selectedBoards(project, id));

/** Ids of the groups and boards in the order of the editor tree. */
export const treeOrder = (project: Project, parentId?: string): string[] => [
  ...childGroups(project, parentId).flatMap((g) => [g.id, ...treeOrder(project, g.id)]),
  ...childBoards(project, parentId).map((b) => b.id),
];

/** Groups containing `groupId` and `groupId` itself, innermost first. */
export function groupChain(project: Project, groupId: string | undefined): BoardGroup[] {
  const chain: BoardGroup[] = [];
  for (let g = findGroup(project, groupId); g; g = findGroup(project, g.parentId)) chain.push(g);
  return chain;
}

const isHidden = (project: Project, board: Board) =>
  board.hidden || groupChain(project, board.groupId).some((g) => g.hidden);

/** The project as it is shown: hidden boards and boards of hidden groups left out. */
export const withoutHiddenBoards = (project: Project): Project => ({
  ...project,
  boards: project.boards.filter((b) => !isHidden(project, b)),
});

/** Key of the boards outside any group, in an estimate scope. */
export const OUTSIDE_GROUPS = '';

/**
 * The project limited to the boards of the given root groups (and their sub-groups), plus the boards
 * outside any group when `scope` holds OUTSIDE_GROUPS. Every board when `scope` is undefined.
 */
export function scopedProject(project: Project, scope?: readonly string[]): Project {
  if (!scope) return project;
  const rootOf = (board: Board) => groupChain(project, board.groupId).at(-1)?.id ?? OUTSIDE_GROUPS;
  return { ...project, boards: project.boards.filter((b) => scope.includes(rootOf(b))) };
}

export const nextGroupName = (project: Project): string =>
  nextName(
    'G',
    project.groups.map((g) => g.name),
  );

/** False when `id` is a group and `parentId` is that group or one nested in it. */
export const canMoveInto = (project: Project, id: string, parentId: string | undefined): boolean =>
  parentId === undefined || !findGroup(project, id) || !subtreeGroupIds(project, id).has(parentId);

/** Puts a board or a group into `parentId` (the root when undefined). */
export function setParent(project: Project, id: string, parentId: string | undefined): void {
  if (!canMoveInto(project, id, parentId)) return;
  const board = findBoard(project, id);
  if (board) board.groupId = parentId;
  const group = findGroup(project, id);
  if (group) group.parentId = parentId;
}

/** Removes a board, or a group with everything in it, and the joint settings of the removed boards. */
export function removeNode(project: Project, id: string): void {
  const boards = new Set(selectedBoards(project, id).map((b) => b.id));
  const groups = findGroup(project, id) ? subtreeGroupIds(project, id) : new Set<string>();
  project.boards = project.boards.filter((b) => !boards.has(b.id));
  project.groups = project.groups.filter((g) => !groups.has(g.id));
  project.joints = project.joints.filter((s) => !s.key.split('|').some((boardId) => boards.has(boardId)));
}

/** Deletes the group; what it contains moves up to its parent. */
export function ungroup(project: Project, groupId: string): void {
  const group = findGroup(project, groupId);
  if (!group) return;
  for (const board of childBoards(project, groupId)) board.groupId = group.parentId;
  for (const child of childGroups(project, groupId)) child.parentId = group.parentId;
  project.groups = project.groups.filter((g) => g !== group);
}

export function extractSubtree(project: Project, id: string): Subtree {
  const group = findGroup(project, id);
  const groups = group ? project.groups.filter((g) => subtreeGroupIds(project, id).has(g.id)) : [];
  return structuredClone({ rootId: id, boards: selectedBoards(project, id), groups });
}

/**
 * Adds a copy of `source` with new ids, moved by `offset`, in the same parent as the source
 * (or at the root if that parent is gone). Returns what was added.
 */
export function insertCopy(project: Project, source: Subtree, offset: Vec3): Subtree {
  const ids = new Map([...source.groups, ...source.boards].map((item) => [item.id, crypto.randomUUID()]));
  const parent = (id: string | undefined) =>
    id === undefined ? undefined : (ids.get(id) ?? (findGroup(project, id) ? id : undefined));
  const groups = source.groups.map((g) => ({
    ...structuredClone(g),
    id: ids.get(g.id)!,
    parentId: parent(g.parentId),
    name: g.id === source.rootId ? nextGroupName(project) : g.name,
  }));
  project.groups.push(...groups);
  const boards = source.boards.map((b) => {
    const copy = structuredClone(b);
    copy.id = ids.get(b.id)!;
    copy.groupId = parent(b.groupId);
    copy.name = nextBoardName(project);
    copy.origin = { x: b.origin.x + offset.x, y: b.origin.y + offset.y, z: b.origin.z + offset.z };
    project.boards.push(copy);
    return copy;
  });
  return structuredClone({ rootId: ids.get(source.rootId)!, boards, groups });
}

/** Offset stacking a copy against the boards, along the axis where their box is the thinnest. */
export function stackOffset(project: Project, boards: Board[]): Vec3 {
  const offset = { x: 0, y: 0, z: 0 };
  const box = boardsBox(project, boards);
  if (!box) return offset;
  const size = { x: box.max.x - box.min.x, y: box.max.y - box.min.y, z: box.max.z - box.min.z };
  const axis = AXES.reduce((best, a) => (size[a] < size[best] ? a : best));
  offset[axis] = size[axis];
  return offset;
}

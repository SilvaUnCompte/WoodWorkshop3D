import {
  boardBox,
  boardsBox,
  createBoard,
  faceTouches,
  findBoard,
  findTemplate,
  resizeBoards,
  rotateBoards,
  widthAxis,
} from '../model/boards';
import type { EditorState } from '../model/EditorState';
import {
  extractSubtree,
  findGroup,
  insertCopy,
  nextGroupName,
  parentOf,
  removeNode,
  selectedBoards,
  selectionBoards,
  setParent,
  stackOffset,
  topSelection,
  ungroup,
  type Subtree,
} from '../model/groups';
import type { Store } from '../model/Store';
import type { Axis, Board, BoardGroup, Project, Vec3 } from '../model/types';

/** `resizeBoards`, moving the face that is free when only one of the two lies against another board. */
function resizeKeepingJoints(
  project: Project,
  boards: Board[],
  axis: Axis,
  size: number,
  fromMin: boolean,
): void {
  const box = boardsBox(project, boards);
  if (!box) return;
  const others = project.boards.filter((b) => !boards.includes(b)).map((b) => boardBox(project, b));
  const minJoined = faceTouches(box, others, axis, -1);
  const maxJoined = faceTouches(box, others, axis, 1);
  resizeBoards(project, boards, axis, size, minJoined === maxJoined ? fromMin : maxJoined);
}

/** Gap left between a new board and the existing ones when nothing is selected. */
const NEW_BOARD_GAP = 100;

/**
 * Operations on the selected boards and groups, shared by the panels and the keyboard shortcuts.
 * With several items selected, each one gets the same change.
 */
export class BoardCommands {
  private readonly store: Store;
  private readonly editor: EditorState;
  private clipboard: Subtree[] = [];

  constructor(store: Store, editor: EditorState) {
    this.store = store;
    this.editor = editor;
  }

  /** Selected items that still exist, the main one first; items inside a selected group are left out. */
  private get selectedIds(): string[] {
    return topSelection(this.store.state, this.editor.selectedIds);
  }

  /** Applies `recipe` to each selected item (its boards), as one undo step. */
  private updateEach(recipe: (boards: Board[], project: Project, id: string) => void): void {
    const ids = this.selectedIds;
    if (!ids.length) return;
    this.store.update((project) => {
      for (const id of ids) recipe(selectedBoards(project, id), project, id);
    });
  }

  /** Adds a board against the main selection, in the selected group or the group of the selected board. */
  add(templateId: string): void {
    const project = this.store.state;
    const template = findTemplate(project, templateId);
    if (!template) return;
    const [main] = this.selectedIds;
    const board = createBoard(project, template, this.newBoardOrigin(main));
    board.groupId = findGroup(project, main)?.id ?? findBoard(project, main)?.groupId;
    this.store.update((draft) => draft.boards.push(board));
    this.editor.select(board.id);
  }

  private newBoardOrigin(main: string | undefined): Vec3 {
    const project = this.store.state;
    const selected = boardsBox(project, selectedBoards(project, main));
    if (selected) return { x: selected.max.x, y: selected.min.y, z: selected.min.z };
    const all = boardsBox(project, project.boards);
    return { x: all ? all.max.x + NEW_BOARD_GAP : 0, y: 0, z: 0 };
  }

  /** New group holding the selection, in the parent of the main selection. Empty when nothing is selected. */
  group(): void {
    const ids = this.selectedIds;
    const project = this.store.state;
    const group: BoardGroup = {
      id: crypto.randomUUID(),
      name: nextGroupName(project),
      parentId: ids.length ? parentOf(project, ids[0]) : undefined,
    };
    this.store.update((draft) => {
      draft.groups.push(group);
      for (const id of ids) setParent(draft, id, group.id);
    });
    this.editor.select(group.id);
  }

  /** Dissolves the selected groups, keeping their content. */
  ungroup(): void {
    const groups = this.selectedIds.filter((id) => findGroup(this.store.state, id));
    if (!groups.length) return;
    this.store.update((project) => groups.forEach((id) => ungroup(project, id)));
    this.editor.select(undefined);
  }

  /** Shows or hides a board or a group in the editor. */
  toggleHidden(id: string): void {
    this.store.update((project) => {
      const item = findBoard(project, id) ?? findGroup(project, id);
      if (item) item.hidden = !item.hidden;
    });
  }

  /** Moves the items into `parentId`; when `id` is selected, the whole selection moves with it. */
  setParent(ids: string[], parentId: string | undefined): void {
    const moved = ids.filter((id) => parentOf(this.store.state, id) !== parentId);
    if (!moved.length) return;
    this.store.update((project) => moved.forEach((id) => setParent(project, id, parentId)));
  }

  /** Moves the selection into `parentId`. */
  setSelectionParent(parentId: string | undefined): void {
    this.setParent(this.selectedIds, parentId);
  }

  rename(name: string): void {
    this.updateEach((_, project, id) => {
      const item = findBoard(project, id) ?? findGroup(project, id);
      if (item) item.name = name;
    });
  }

  /** Copies the selection, stacked against it. */
  duplicate(): void {
    const project = this.store.state;
    this.addCopies(this.selectedIds.map((id) => extractSubtree(project, id)));
  }

  copy(): void {
    const project = this.store.state;
    const ids = this.selectedIds;
    if (ids.length) this.clipboard = ids.map((id) => extractSubtree(project, id));
  }

  /** Adds a copy of the clipboard; pasting again stacks the next copy on this one. */
  paste(): void {
    if (this.clipboard.length) this.clipboard = this.addCopies(this.clipboard);
  }

  /** Adds copies of the sources, all moved by the same offset, and selects them. */
  private addCopies(sources: Subtree[]): Subtree[] {
    if (!sources.length) return [];
    let copies: Subtree[] = [];
    this.store.update((project) => {
      const offset = stackOffset(
        project,
        sources.flatMap((s) => s.boards),
      );
      copies = sources.map((source) => insertCopy(project, source, offset));
    });
    this.editor.selectAll(copies.map((c) => c.rootId));
    return copies;
  }

  remove(): void {
    const ids = this.selectedIds;
    if (!ids.length) return;
    this.store.update((project) => ids.forEach((id) => removeNode(project, id)));
    this.editor.select(undefined);
  }

  /** Quarter turn of each selected item about its own centre. */
  rotate(around: Axis): void {
    this.updateEach((boards, project) => rotateBoards(project, boards, around));
  }

  /** Moves the whole selection by `delta` along `axis`. */
  moveBy(axis: Axis, delta: number): void {
    this.updateEach((boards) => boards.forEach((board) => (board.origin[axis] += delta)));
  }

  /** Moves each selected item so that its box starts at `value` along `axis`. */
  moveTo(axis: Axis, value: number): void {
    this.updateEach((boards, project) => {
      const box = boardsBox(project, boards);
      if (!box) return;
      for (const board of boards) board.origin[axis] += value - box.min[axis];
    });
  }

  /**
   * Scales each selected item to `size` along `axis`, keeping in place the face that lies against
   * another board; when neither or both do, `fromMin` keeps the max face in place.
   */
  resize(axis: Axis, size: number, fromMin = false): void {
    this.updateEach((boards, project) => resizeKeepingJoints(project, boards, axis, size, fromMin));
  }

  /** Sets the length or width of every selected board, keeping its joints like `resize`. */
  resizeDimension(dimension: 'length' | 'width', size: number): void {
    const ids = this.selectedIds;
    this.store.update((project) => {
      for (const board of selectionBoards(project, ids)) {
        const axis = dimension === 'length' ? board.lengthAxis : widthAxis(board);
        resizeKeepingJoints(project, [board], axis, size, false);
      }
    });
  }

  /** Applies a change to every selected board (and the boards of the selected groups), as one undo step. */
  edit(recipe: (board: Board) => void): void {
    const ids = this.selectedIds;
    this.store.update((project) => selectionBoards(project, ids).forEach(recipe));
  }
}

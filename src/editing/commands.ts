import {
  boardBox,
  boardThickness,
  createBoard,
  findBoard,
  findTemplate,
  nextBoardName,
  rotateBoard,
} from '../model/boards';
import type { EditorState } from '../model/EditorState';
import type { Store } from '../model/Store';
import type { Axis, Board, Vec3 } from '../model/types';

/** Gap left between a new board and the existing ones when nothing is selected. */
const NEW_BOARD_GAP = 100;

/** Board operations shared by the panels and the keyboard shortcuts. */
export class BoardCommands {
  private readonly store: Store;
  private readonly editor: EditorState;
  private clipboard?: Board;

  constructor(store: Store, editor: EditorState) {
    this.store = store;
    this.editor = editor;
  }

  private get selected() {
    return findBoard(this.store.state, this.editor.state.selectedId);
  }

  /** Adds a board against the selected one, or next to the furniture. */
  add(templateId: string): void {
    const project = this.store.state;
    const template = findTemplate(project, templateId);
    if (!template) return;
    const board = createBoard(project, template, this.newBoardOrigin());
    this.store.update((draft) => draft.boards.push(board));
    this.editor.select(board.id);
  }

  private newBoardOrigin(): Vec3 {
    const project = this.store.state;
    const selected = this.selected;
    if (selected) {
      const box = boardBox(project, selected);
      return { x: box.max.x, y: box.min.y, z: box.min.z };
    }
    const right = Math.max(...project.boards.map((b) => boardBox(project, b).max.x));
    return { x: project.boards.length ? right + NEW_BOARD_GAP : 0, y: 0, z: 0 };
  }

  /** Copies the selected board, stacked against it (face to face). */
  duplicate(): void {
    const source = this.selected;
    if (source) this.addCopy(source);
  }

  copy(): void {
    const source = this.selected;
    if (source) this.clipboard = structuredClone(source);
  }

  /** Adds a copy of the copied board; pasting again stacks the next copy on this one. */
  paste(): void {
    if (this.clipboard) this.clipboard = structuredClone(this.addCopy(this.clipboard));
  }

  /** New board like `source`, stacked on it along its thickness. */
  private addCopy(source: Board): Board {
    const copy = structuredClone(source);
    copy.id = crypto.randomUUID();
    copy.name = nextBoardName(this.store.state);
    copy.origin[source.thicknessAxis] += boardThickness(this.store.state, source);
    this.store.update((project) => project.boards.push(copy));
    this.editor.select(copy.id);
    return copy;
  }

  remove(): void {
    const selected = this.selected;
    if (!selected) return;
    this.store.update((project) => {
      project.boards = project.boards.filter((b) => b.id !== selected.id);
      project.joints = project.joints.filter((s) => !s.key.split('|').includes(selected.id));
    });
    this.editor.select(undefined);
  }

  rotate(around: Axis): void {
    const id = this.editor.state.selectedId;
    this.store.update((project) => {
      const board = findBoard(project, id);
      if (board) rotateBoard(board, around, boardThickness(project, board));
    });
  }

  /** Applies a change to the selected board as one undo step. */
  edit(recipe: (board: NonNullable<ReturnType<typeof findBoard>>) => void): void {
    const id = this.editor.state.selectedId;
    this.store.update((project) => {
      const board = findBoard(project, id);
      if (board) recipe(board);
    });
  }
}

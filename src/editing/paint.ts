import { findBoard } from '../model/boards';
import { DEFAULT_ROOM } from '../model/defaults';
import type { Store } from '../model/Store';
import type { BoardFace, Coat, Room, RoomSurface } from '../model/types';

/** Changes made in the Visualization tab, each one undoable. A coat of undefined removes the paint. */
export class PaintCommands {
  private readonly store: Store;

  constructor(store: Store) {
    this.store = store;
  }

  /** Paint bucket: the whole board gets the coat, its painted faces included. */
  paintBoard(boardId: string, coat: Coat | undefined): void {
    this.store.update((project) => {
      const board = findBoard(project, boardId);
      if (board) board.paint = coat ? { coat } : undefined;
    });
  }

  /** Paint drop: one face. Without a coat, the face is left bare, even on a painted board. */
  paintFace(boardId: string, face: BoardFace, coat: Coat | undefined): void {
    this.store.update((project) => {
      const board = findBoard(project, boardId);
      if (!board) return;
      const faces = { ...board.paint?.faces, [face]: coat ?? null };
      if (!coat && !board.paint?.coat) delete faces[face];
      board.paint = { ...board.paint, faces };
    });
  }

  setSurface(part: keyof Room, patch: Partial<RoomSurface>): void {
    this.store.update((project) => {
      const room = project.room ?? structuredClone(DEFAULT_ROOM);
      room[part] = { ...room[part], ...patch };
      project.room = room;
    });
  }
}

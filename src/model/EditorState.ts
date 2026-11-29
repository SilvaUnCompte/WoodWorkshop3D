import mitt from 'mitt';
import type { Axis } from './types';

export const TABS = ['preparation', 'editor', 'joints', 'estimates'] as const;
export type Tab = (typeof TABS)[number];

/** A board face: the axis of its normal and on which side of the board it is. */
export interface Face {
  boardId: string;
  axis: Axis;
  sign: 1 | -1;
}

export interface EditorFields {
  tab: Tab;
  hoveredId?: string;
  selectedId?: string;
  /** Extrudable face under the pointer, on the selected board. */
  hoveredFace?: Face;
  /** Side of the board where each dimension label is shown (the last face dragged on that axis). */
  labelSides: Partial<Record<Axis, 1 | -1>>;
  /** Axis whose dimension label is being typed in. */
  editingAxis?: Axis;
  /** Boards laid flat with their dimensions. */
  flat: boolean;
  /** Joints hovered / clicked in the Joints tab. */
  hoveredJoint?: string;
  selectedJoint?: string;
}

type EditorEvents = { change: EditorFields };

const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);

/** UI state that is not part of the project data (not saved, not undoable). */
export class EditorState {
  private fields: EditorFields = { tab: 'preparation', labelSides: {}, flat: false };
  private readonly emitter = mitt<EditorEvents>();

  get state(): Readonly<EditorFields> {
    return this.fields;
  }

  onChange(handler: (state: EditorFields) => void): void {
    this.emitter.on('change', handler);
  }

  set(patch: Partial<EditorFields>): void {
    const keys = Object.keys(patch) as (keyof EditorFields)[];
    if (keys.every((key) => same(patch[key], this.fields[key]))) return;
    const next = { ...this.fields, ...patch };
    // The flat layout only exists in the editor.
    if (next.tab !== 'editor') next.flat = false;
    if (next.selectedId !== this.fields.selectedId) {
      next.labelSides = {};
      next.editingAxis = undefined;
      next.hoveredFace = undefined;
    }
    this.fields = next;
    this.emitter.emit('change', this.fields);
  }

  toggleFlat(): void {
    this.set({ flat: !this.fields.flat, selectedId: undefined, hoveredId: undefined });
  }

  select(boardId: string | undefined): void {
    this.set({ selectedId: boardId });
  }
}

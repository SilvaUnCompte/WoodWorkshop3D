import mitt from 'mitt';
import type { Axis, Finish } from './types';

export const TABS = ['preparation', 'editor', 'joints', 'estimates', 'visualization'] as const;
export type Tab = (typeof TABS)[number];

/** Visualization tools: paint a whole board or one face, or the settings of the floor or the walls. */
export const VISUAL_TOOLS = ['bucket', 'drop', 'floor', 'walls'] as const;
export type VisualTool = (typeof VISUAL_TOOLS)[number];

/** A face of the selection box: the axis of its normal and on which side of the box it is. */
export interface Face {
  axis: Axis;
  sign: 1 | -1;
}

export interface EditorFields {
  tab: Tab;
  hoveredId?: string;
  /** Selected board or group whose settings are shown: the first one picked. */
  selectedId?: string;
  /** Other boards and groups selected with it (Ctrl / Shift click), edited together. */
  extraSelected: string[];
  /** Extrudable face under the pointer, on the selection. */
  hoveredFace?: Face;
  /** Side of the board where each dimension label is shown (the last face dragged on that axis). */
  labelSides: Partial<Record<Axis, 1 | -1>>;
  /** Axis whose dimension label is being typed in. */
  editingAxis?: Axis;
  /** Shift held: distances from the selection to the boards around it are shown. */
  showSpacing: boolean;
  /** Index of the spacing label being typed in (it stays shown once Shift is released). */
  editingSpacing?: number;
  /** Boards laid flat with their dimensions. */
  flat: boolean;
  /** Joints hovered / clicked in the Joints tab. */
  hoveredJoint?: string;
  selectedJoint?: string;
  /** Root groups counted in the Estimates tab (see `scopedProject`), every board when undefined. */
  estimateScope?: string[];
  visualTool: VisualTool;
  /** Colour (#rrggbb) of the paint tools; undefined removes the paint (natural material). */
  paintColor?: string;
  paintFinish: Finish;
}

type EditorEvents = { change: EditorFields };

export const selectedIdsOf = ({ selectedId, extraSelected }: EditorFields): string[] =>
  selectedId ? [selectedId, ...extraSelected] : [];

const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);

/** UI state that is not part of the project data (not saved, not undoable). */
export class EditorState {
  private fields: EditorFields = {
    tab: 'preparation',
    labelSides: {},
    flat: false,
    extraSelected: [],
    showSpacing: false,
    visualTool: 'bucket',
    paintColor: '#3d6f8e',
    paintFinish: 'paint',
  };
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
      next.editingSpacing = undefined;
      next.hoveredFace = undefined;
    }
    this.fields = next;
    this.emitter.emit('change', this.fields);
  }

  toggleFlat(): void {
    this.set({ flat: !this.fields.flat, selectedId: undefined, extraSelected: [], hoveredId: undefined });
  }

  /** Every selected board and group, the main one first. */
  get selectedIds(): string[] {
    return selectedIdsOf(this.fields);
  }

  /** Selection on a click: Ctrl adds or removes `id`, Shift takes the range from the main selection. */
  clickSelect(id: string, event: MouseEvent, order: () => string[]): void {
    if (event.ctrlKey || event.metaKey) this.toggleSelected(id);
    else if (event.shiftKey) this.selectRange(id, order());
    else this.select(id);
  }

  /** Selects only `id`. */
  select(id: string | undefined): void {
    this.set({ selectedId: id, extraSelected: [] });
  }

  /** Selects several items, the first one being the main one. */
  selectAll(ids: string[]): void {
    this.set({ selectedId: ids[0], extraSelected: ids.slice(1) });
  }

  /** Adds `id` to the selection or takes it out (Ctrl click). */
  toggleSelected(id: string): void {
    const ids = this.selectedIds;
    this.selectAll(ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id]);
  }

  /** Selects everything between the main selection and `id` in `order` (Shift click). */
  selectRange(id: string, order: string[]): void {
    const anchor = this.fields.selectedId;
    const [from, to] = [order.indexOf(anchor ?? id), order.indexOf(id)].sort((a, b) => a - b);
    if (from < 0) return this.select(id);
    const range = order.slice(from, to + 1).filter((other) => other !== anchor);
    this.selectAll(anchor ? [anchor, ...range] : range);
  }
}

import { Group } from 'three';
import { AXES, boardsBox, boxCenter, findTemplate, MIN_DIMENSION, widthAxis } from '../model/boards';
import type { EditorFields } from '../model/EditorState';
import { selectedBoards } from '../model/groups';
import type { FlatPlacement } from '../model/flatLayout';
import type { Axis, Project } from '../model/types';
import { el } from '../utils/dom';
import { editableLabel } from './editableLabel';
import { clearGroup, cssObject } from './three-utils';

/** Gap (mm) between a face and its dimension label. */
const LABEL_OFFSET = 60;

export interface DimensionActions {
  activate(axis: Axis): void;
  commit(axis: Axis, value: number): void;
  cancel(): void;
}

/**
 * Dimension labels: editable length / width of the selected board, or the three sizes of the selected
 * group, or every board when laid flat.
 */
export class DimensionLayer {
  readonly root = new Group();
  private readonly actions: DimensionActions;

  constructor(actions: DimensionActions) {
    this.actions = actions;
  }

  rebuild(project: Project, editor: EditorFields, flat: FlatPlacement[], showFlat: boolean): void {
    clearGroup(this.root);
    if (showFlat) this.buildFlatLabels(project, flat);
    else if (!editor.flat && editor.tab === 'editor') this.buildSelectionLabels(project, editor);
  }

  private buildSelectionLabels(project: Project, editor: EditorFields): void {
    const boards = selectedBoards(project, editor.selectedId);
    const box = boardsBox(project, boards);
    if (!box) return;
    const [single] = boards;
    // A single board keeps its thickness; a group scales along every axis.
    const axes =
      boards.length === 1 && single.id === editor.selectedId ? [single.lengthAxis, widthAxis(single)] : AXES;
    for (const axis of axes) {
      const side = editor.labelSides[axis] ?? 1;
      const position = boxCenter(box);
      position[axis] = (side > 0 ? box.max[axis] : box.min[axis]) + side * LABEL_OFFSET;
      const label = editableLabel({
        value: box.max[axis] - box.min[axis],
        unit: ' mm',
        active: editor.editingAxis === axis,
        editable: true,
        min: MIN_DIMENSION,
        onActivate: () => this.actions.activate(axis),
        onCommit: (value) => this.actions.commit(axis, value),
        onCancel: () => this.actions.cancel(),
      });
      this.root.add(cssObject(label, position.x, position.y, position.z));
    }
  }

  private buildFlatLabels(project: Project, flat: FlatPlacement[]): void {
    for (const { board, center, thickness } of flat) {
      const template = findTemplate(project, board.templateId);
      const label = el(
        'div',
        { className: 'flat-label' },
        el('strong', { textContent: board.name }),
        el('span', { textContent: `${board.length} × ${board.width} × ${thickness}` }),
        el('small', { textContent: template?.name ?? '' }),
      );
      this.root.add(cssObject(label, center.x, center.y * 2, center.z));
    }
  }
}

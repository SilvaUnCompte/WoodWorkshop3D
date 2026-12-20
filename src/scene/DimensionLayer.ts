import { BufferGeometry, Group, LineDashedMaterial, LineSegments, Vector3 } from 'three';
import {
  AXES,
  boardBox,
  boardsBox,
  boxCenter,
  findTemplate,
  MIN_DIMENSION,
  widthAxis,
} from '../model/boards';
import { selectedIdsOf, type EditorFields } from '../model/EditorState';
import { selectedBoards, selectionBoards } from '../model/groups';
import type { FlatPlacement } from '../model/flatLayout';
import type { Axis, Project } from '../model/types';
import { el } from '../utils/dom';
import { spacings } from '../utils/spacing';
import { SCENE_COLORS } from '../theme';
import { editableLabel } from './editableLabel';
import { clearGroup, cssObject } from './three-utils';

/** Gap (mm) between a face and its dimension label. */
const LABEL_OFFSET = 60;
const SPACING_LINE = new LineDashedMaterial({
  color: SCENE_COLORS.accent,
  dashSize: 8,
  gapSize: 6,
  depthTest: false,
  transparent: true,
});

/** For a group, the horizontal axis its label of each dimension is pushed along. */
const ACROSS: Record<Axis, Axis> = { x: 'z', y: 'x', z: 'x' };

export interface DimensionActions {
  activate(axis: Axis): void;
  commit(axis: Axis, value: number): void;
  activateSpacing(index: number): void;
  /** Moves the selection by `delta` along `axis`. */
  moveSelection(axis: Axis, delta: number): void;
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
    else if (!editor.flat && editor.tab === 'editor') {
      // With Shift held, the distances replace the sizes, which would cover them.
      if (editor.showSpacing || editor.editingSpacing !== undefined) this.buildSpacingLabels(project, editor);
      else this.buildSelectionLabels(project, editor);
    }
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
      // Beside the edge it measures: centred along `axis`, pushed out across it.
      const across = axes.length === 2 ? axes.find((a) => a !== axis)! : ACROSS[axis];
      const side = editor.labelSides[across] ?? 1;
      const position = boxCenter(box);
      position[across] = (side > 0 ? box.max[across] : box.min[across]) + side * LABEL_OFFSET;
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

  /** Distances to the boards around the selection, with a dashed line; typing one moves the selection. */
  private buildSpacingLabels(project: Project, editor: EditorFields): void {
    const selection = selectionBoards(project, selectedIdsOf(editor));
    const box = boardsBox(project, selection);
    if (!box) return;
    const others = project.boards.filter((b) => !selection.includes(b)).map((b) => boardBox(project, b));
    const points: Vector3[] = [];
    spacings(box, others).forEach(({ axis, value, from, to, direction }, index) => {
      points.push(new Vector3(from.x, from.y, from.z), new Vector3(to.x, to.y, to.z));
      const label = editableLabel({
        value,
        unit: ' mm',
        active: editor.editingSpacing === index,
        editable: true,
        min: 0,
        className: 'spacing-label',
        onActivate: () => this.actions.activateSpacing(index),
        onCommit: (typed) => this.actions.moveSelection(axis, direction * (typed - value)),
        onCancel: () => this.actions.cancel(),
      });
      this.root.add(cssObject(label, (from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2));
    });
    const lines = new LineSegments(new BufferGeometry().setFromPoints(points), SPACING_LINE.clone());
    lines.computeLineDistances();
    // Drawn through the boards: a gap is often hidden behind one.
    lines.renderOrder = 3;
    this.root.add(lines);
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

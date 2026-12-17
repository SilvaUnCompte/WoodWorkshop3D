import { type Intersection, Plane, Vector3 } from 'three';
import { AXES, boardBox, boardsBox, dimensionOn, findBoard, resizeBoards, type Box } from '../model/boards';
import type { EditorState, Face } from '../model/EditorState';
import { selectionBoards, treeOrder, withoutHiddenBoards } from '../model/groups';
import type { Store } from '../model/Store';
import type { Axis, Board, Project } from '../model/types';
import { snapFace, snapMove } from '../utils/snapping';
import type { SceneManager } from './SceneManager';
import { axisVector, dominantAxis } from './three-utils';

/** Magnet distance, in screen pixels so it feels the same at any zoom. */
const MAGNET_PX = 10;
/** Pointer travel (px) below which a press on empty space counts as a click. */
/** Distance (mm) under which a hit point lies on an outer face of the board. */
const FACE_TOLERANCE = 0.5;
export const CLICK_TOLERANCE_PX = 4;
/** Below this vertical component of the view direction, a horizontal drag plane is too grazing to use. */
const GRAZING_SLOPE = 0.35;

interface MoveDrag {
  kind: 'move';
  plane: Plane;
}

interface ExtrudeDrag {
  kind: 'extrude';
  face: Face;
}

/** Drag of the selection: its boards and their box as they were when the drag began. */
interface DragStart {
  start: Vector3;
  startBoards: Board[];
  startBox: Box;
  started: boolean;
}

type Drag = (MoveDrag | ExtrudeDrag) & DragStart;

/** Mouse handling of the editor: hover, selection, moving and extruding the selected board or group. */
export class Interaction {
  private drag?: Drag;
  private pressOnEmpty?: { x: number; y: number };
  private ctrlClicked?: string;
  private readonly scene: SceneManager;
  private readonly store: Store;
  private readonly editor: EditorState;

  constructor(container: HTMLElement, scene: SceneManager, store: Store, editor: EditorState) {
    this.scene = scene;
    this.store = store;
    this.editor = editor;
    // Capture phase: runs before the camera controls listening on the canvas, so a drag can stop them.
    container.addEventListener('pointerdown', (event) => this.onPointerDown(event), { capture: true });
    window.addEventListener('pointermove', (event) => this.onPointerMove(event));
    window.addEventListener('pointerup', (event) => this.onPointerUp(event));
  }

  private get enabled(): boolean {
    return this.editor.state.tab === 'editor' && !this.editor.state.flat;
  }

  private onPointerDown(event: PointerEvent): void {
    if (event.target !== this.scene.canvas || event.button !== 0 || !this.enabled) return;
    const hit = this.scene.pickBoard(event.clientX, event.clientY);
    const boardId = hit?.object.userData.boardId as string | undefined;
    if (!hit || !boardId) {
      this.pressOnEmpty = { x: event.clientX, y: event.clientY };
      return;
    }
    event.stopPropagation();
    const startBoards = this.selection();
    if (!startBoards.some((b) => b.id === boardId)) {
      this.editor.clickSelect(boardId, event, () => treeOrder(this.store.state));
      return;
    }
    // Ctrl on a selected board: a drag moves vertically, a click takes the board out of the selection.
    this.ctrlClicked = event.ctrlKey || event.metaKey ? boardId : undefined;
    const face = this.extrudableFace(hit, boardId);
    const common = {
      start: hit.point.clone(),
      startBoards: structuredClone(startBoards),
      startBox: boardsBox(this.store.state, startBoards)!,
      started: false,
    };
    if (face) {
      this.drag = { kind: 'extrude', face, ...common };
      this.editor.set({ labelSides: { ...this.editor.state.labelSides, [face.axis]: face.sign } });
    } else {
      this.drag = {
        kind: 'move',
        plane: this.dragPlane(hit.point, event.ctrlKey || event.metaKey),
        ...common,
      };
    }
    this.scene.rig.setInteractive(false);
  }

  private onPointerMove(event: PointerEvent): void {
    if (this.drag) {
      if (!this.drag.started) {
        this.store.beginTransaction();
        this.drag.started = true;
      }
      if (this.drag.kind === 'move') this.move(this.drag, event);
      else this.extrude(this.drag, event);
      return;
    }
    if (event.target === this.scene.canvas && this.enabled && event.buttons === 0) this.hover(event);
  }

  private onPointerUp(event: PointerEvent): void {
    if (this.drag) {
      if (this.drag.started) this.store.endTransaction();
      else if (this.ctrlClicked && this.editor.selectedIds.includes(this.ctrlClicked)) {
        this.editor.toggleSelected(this.ctrlClicked);
      }
      this.drag = undefined;
      this.scene.rig.setInteractive(true);
    }
    const press = this.pressOnEmpty;
    this.pressOnEmpty = undefined;
    if (press && Math.hypot(event.clientX - press.x, event.clientY - press.y) < CLICK_TOLERANCE_PX) {
      this.editor.select(undefined);
    }
  }

  private hover(event: PointerEvent): void {
    const hit = this.scene.pickBoard(event.clientX, event.clientY);
    const hoveredId = hit?.object.userData.boardId as string | undefined;
    let hoveredFace: Face | undefined;
    let cursor = hoveredId ? 'pointer' : '';
    if (hit && hoveredId && this.selection().some((b) => b.id === hoveredId)) {
      hoveredFace = this.extrudableFace(hit, hoveredId);
      cursor = hoveredFace ? 'col-resize' : 'move';
    }
    this.scene.canvas.style.cursor = cursor;
    this.editor.set({ hoveredId, hoveredFace });
  }

  private move(drag: MoveDrag & DragStart, event: PointerEvent): void {
    this.scene.aim(event.clientX, event.clientY);
    const point = this.scene.raycaster.ray.intersectPlane(drag.plane, new Vector3());
    if (!point) return;
    const delta = point.sub(drag.start);
    if (event.ctrlKey || event.metaKey) {
      delta.x = delta.z = 0;
    } else if (event.shiftKey) {
      const axis = dominantAxis(delta);
      for (const other of AXES) if (other !== axis) delta[other] = 0;
    }
    const shift = { x: Math.round(delta.x), y: Math.round(delta.y), z: Math.round(delta.z) };
    const moved: Box = {
      min: {
        x: drag.startBox.min.x + shift.x,
        y: drag.startBox.min.y + shift.y,
        z: drag.startBox.min.z + shift.z,
      },
      max: {
        x: drag.startBox.max.x + shift.x,
        y: drag.startBox.max.y + shift.y,
        z: drag.startBox.max.z + shift.z,
      },
    };
    const threshold = event.altKey ? 0 : this.magnetThreshold(drag.start);
    const snap = snapMove(moved, this.otherBoxes(drag.startBoards), threshold);
    this.updateFromStart(drag, (boards) => {
      for (const board of boards) for (const axis of AXES) board.origin[axis] += shift[axis] + snap[axis];
    });
  }

  private extrude(drag: ExtrudeDrag & DragStart, event: PointerEvent): void {
    const { axis, sign } = drag.face;
    this.scene.aim(event.clientX, event.clientY);
    const travel = this.travelAlong(drag.start, axis);
    if (travel === undefined) return;
    const startFace = sign > 0 ? drag.startBox.max[axis] : drag.startBox.min[axis];
    let face = Math.round(startFace + travel);
    if (!event.altKey) {
      const others = this.otherBoxes(drag.startBoards);
      face = snapFace(face, drag.startBox, axis, others, this.magnetThreshold(drag.start));
    }
    const size = sign > 0 ? face - drag.startBox.min[axis] : drag.startBox.max[axis] - face;
    this.updateFromStart(drag, (boards, project) => resizeBoards(project, boards, axis, size, sign < 0));
  }

  /** Puts the dragged boards back as they were at the start of the drag, then applies `recipe` to them. */
  private updateFromStart(drag: DragStart, recipe: (boards: Board[], project: Project) => void): void {
    this.store.update((project) => {
      const boards = drag.startBoards.flatMap((start) => {
        const board = findBoard(project, start.id);
        return board ? [Object.assign(board, structuredClone(start))] : [];
      });
      recipe(boards, project);
    });
  }

  /** Signed distance along `axis` from `start` to the point of that axis line closest to the pointer ray. */
  private travelAlong(start: Vector3, axis: Axis): number | undefined {
    const { origin, direction } = this.scene.raycaster.ray;
    const u = axisVector(axis);
    const w = start.clone().sub(origin);
    const b = u.dot(direction);
    const denominator = 1 - b * b;
    if (denominator < 1e-6) return undefined;
    return (b * direction.dot(w) - u.dot(w)) / denominator;
  }

  /**
   * Horizontal plane through `point`, unless the camera looks almost horizontally (front / side views)
   * or `vertical` is asked: then the vertical plane facing the camera the most.
   */
  private dragPlane(point: Vector3, vertical: boolean): Plane {
    const direction = this.scene.rig.camera.getWorldDirection(new Vector3());
    const horizontal = !vertical && Math.abs(direction.y) > GRAZING_SLOPE;
    direction.y = 0;
    const normal = horizontal ? axisVector('y') : axisVector(dominantAxis(direction));
    return new Plane().setFromNormalAndCoplanarPoint(normal, point);
  }

  /** Boards of the selected board or group. */
  private selection(): Board[] {
    return selectionBoards(this.store.state, this.editor.selectedIds);
  }

  /**
   * Face of the selection box under the pointer, when it can be stretched: an edge of a board lying on
   * the outside of the selection. Large faces and the inner walls of cutouts move the selection instead.
   */
  private extrudableFace(hit: Intersection, boardId: string): Face | undefined {
    const normal = hit.face!.normal.clone().transformDirection(hit.object.matrixWorld);
    const axis = dominantAxis(normal);
    const sign = normal[axis] > 0 ? 1 : -1;
    const board = findBoard(this.store.state, boardId)!;
    const box = boardsBox(this.store.state, this.selection())!;
    const outer = Math.abs(hit.point[axis] - (sign > 0 ? box.max[axis] : box.min[axis])) < FACE_TOLERANCE;
    return outer && dimensionOn(board, axis) !== 'thickness' ? { axis, sign } : undefined;
  }

  private magnetThreshold(point: Vector3): number {
    return MAGNET_PX * this.scene.rig.worldPerPixel(point);
  }

  /** Boxes of the visible boards that are not being dragged, for the magnet. */
  private otherBoxes(dragged: Board[]): Box[] {
    const project = this.store.state;
    return withoutHiddenBoards(project)
      .boards.filter((b) => !dragged.some((d) => d.id === b.id))
      .map((b) => boardBox(project, b));
  }
}

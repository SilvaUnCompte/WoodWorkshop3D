import { type Intersection, Plane, Vector3 } from 'three';
import { AXES, boardBox, dimensionOn, findBoard, resizeBoard, type Box } from '../model/boards';
import type { EditorState, Face } from '../model/EditorState';
import type { Store } from '../model/Store';
import type { Axis, Vec3 } from '../model/types';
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
  boardId: string;
  plane: Plane;
  start: Vector3;
  startOrigin: Vec3;
}

interface ExtrudeDrag {
  kind: 'extrude';
  face: Face;
  start: Vector3;
  /** Box before the drag: the opposite face stays where it is. */
  startBox: Box;
}

type Drag = (MoveDrag | ExtrudeDrag) & { started: boolean };

/** Mouse handling of the editor: hover, selection, moving and extruding boards. */
export class Interaction {
  private drag?: Drag;
  private pressOnEmpty?: { x: number; y: number };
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
    if (boardId !== this.editor.state.selectedId) {
      this.editor.select(boardId);
      return;
    }
    const face = this.faceOf(hit, boardId);
    const board = findBoard(this.store.state, boardId)!;
    if (dimensionOn(board, face.axis) === 'thickness') {
      this.drag = {
        kind: 'move',
        boardId,
        plane: this.dragPlane(hit.point, event.ctrlKey || event.metaKey),
        start: hit.point.clone(),
        startOrigin: { ...board.origin },
        started: false,
      };
    } else {
      this.drag = {
        kind: 'extrude',
        face,
        start: hit.point.clone(),
        startBox: boardBox(this.store.state, board),
        started: false,
      };
      this.editor.set({ labelSides: { ...this.editor.state.labelSides, [face.axis]: face.sign } });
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
    if (hit && hoveredId && hoveredId === this.editor.state.selectedId) {
      const face = this.faceOf(hit, hoveredId);
      const board = findBoard(this.store.state, hoveredId)!;
      const extrudable = dimensionOn(board, face.axis) !== 'thickness';
      hoveredFace = extrudable ? face : undefined;
      cursor = extrudable ? 'col-resize' : 'move';
    }
    this.scene.canvas.style.cursor = cursor;
    this.editor.set({ hoveredId, hoveredFace });
  }

  private move(drag: MoveDrag, event: PointerEvent): void {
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
    const threshold = event.altKey ? 0 : this.magnetThreshold(drag.start);
    this.store.update((project) => {
      const board = findBoard(project, drag.boardId);
      if (!board) return;
      for (const axis of AXES) board.origin[axis] = Math.round(drag.startOrigin[axis] + delta[axis]);
      const shift = snapMove(boardBox(project, board), this.otherBoxes(drag.boardId), threshold);
      for (const axis of AXES) board.origin[axis] += shift[axis];
    });
  }

  private extrude(drag: ExtrudeDrag, event: PointerEvent): void {
    const { axis, sign, boardId } = drag.face;
    this.scene.aim(event.clientX, event.clientY);
    const travel = this.travelAlong(drag.start, axis);
    if (travel === undefined) return;
    const startFace = sign > 0 ? drag.startBox.max[axis] : drag.startBox.min[axis];
    let face = Math.round(startFace + travel);
    if (!event.altKey) {
      face = snapFace(face, drag.startBox, axis, this.otherBoxes(boardId), this.magnetThreshold(drag.start));
    }
    const size = sign > 0 ? face - drag.startBox.min[axis] : drag.startBox.max[axis] - face;
    this.store.update((project) => {
      const board = findBoard(project, boardId);
      if (board) resizeBoard(board, axis, size, sign < 0);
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

  private faceOf(hit: Intersection, boardId: string): Face {
    const normal = hit.face!.normal.clone().transformDirection(hit.object.matrixWorld);
    const axis = dominantAxis(normal);
    const sign = normal[axis] > 0 ? 1 : -1;
    const board = findBoard(this.store.state, boardId)!;
    const box = boardBox(this.store.state, board);
    // The inner walls of a cutout are not outer faces: grabbing them moves the board.
    const outer = Math.abs(hit.point[axis] - (sign > 0 ? box.max[axis] : box.min[axis])) < FACE_TOLERANCE;
    return outer ? { boardId, axis, sign } : { boardId, axis: board.thicknessAxis, sign: 1 };
  }

  private magnetThreshold(point: Vector3): number {
    return MAGNET_PX * this.scene.rig.worldPerPixel(point);
  }

  private otherBoxes(boardId: string): Box[] {
    const project = this.store.state;
    return project.boards.filter((b) => b.id !== boardId).map((b) => boardBox(project, b));
  }
}

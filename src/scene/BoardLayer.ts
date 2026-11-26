import {
  Box3,
  BoxGeometry,
  Color,
  EdgesGeometry,
  Group,
  LineBasicMaterial,
  LineSegments,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PlaneGeometry,
  Quaternion,
  Vector3,
} from 'three';
import { boardBox, boardThickness, boxCenter, findBoard, otherAxes, widthAxis } from '../model/boards';
import type { Face } from '../model/EditorState';
import type { FlatPlacement } from '../model/flatLayout';
import type { Board, Project } from '../model/types';
import { HOVER_MIX, SCENE_COLORS, SELECTED_MIX } from '../theme';
import { axisVector, clearGroup, dominantAxis } from './three-utils';

const BOARD_OPACITY = 0.85;
const FACE_OPACITY = 0.45;
/** Keeps the face highlight just above the face to avoid z-fighting. */
const FACE_LIFT = 0.5;
const boardColor = new Color(SCENE_COLORS.board);
const edgeColor = new Color(SCENE_COLORS.boardEdge);
const accent = new Color(SCENE_COLORS.accent);

interface Pose {
  position: Vector3;
  quaternion: Quaternion;
}

interface BoardView {
  group: Group;
  mesh: Mesh<BoxGeometry, MeshLambertMaterial>;
  edges: LineSegments<EdgesGeometry, LineBasicMaterial>;
  assembled: Pose;
  flat: Pose;
}

/** Local frame of a board mesh: length along x, thickness along y, width along z. */
function assembledPose(project: Project, board: Board): Pose {
  const z = axisVector(widthAxis(board));
  const basis = new Matrix4().makeBasis(axisVector(board.lengthAxis), axisVector(board.thicknessAxis), z);
  // A box is symmetric: flip the width axis to keep a proper rotation.
  if (basis.determinant() < 0)
    basis.makeBasis(axisVector(board.lengthAxis), axisVector(board.thicknessAxis), z.negate());
  const center = boxCenter(boardBox(project, board));
  return {
    position: new Vector3(center.x, center.y, center.z),
    quaternion: new Quaternion().setFromRotationMatrix(basis),
  };
}

const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

/** Board meshes, their highlight and the animation between the assembled and the flat layout. */
export class BoardLayer {
  readonly root = new Group();
  private readonly faceHighlight = new Mesh(
    new PlaneGeometry(1, 1),
    new MeshBasicMaterial({ color: accent, transparent: true, opacity: FACE_OPACITY, depthWrite: false }),
  );
  private views = new Map<string, BoardView>();
  private progress = 0;

  rebuild(project: Project, flat: FlatPlacement[]): void {
    this.root.remove(this.faceHighlight);
    clearGroup(this.root);
    this.views.clear();
    this.root.add(this.faceHighlight);
    const flatById = new Map(flat.map((p) => [p.board.id, p]));
    for (const board of project.boards) {
      const geometry = new BoxGeometry(board.length, boardThickness(project, board), board.width);
      const mesh = new Mesh(
        geometry,
        new MeshLambertMaterial({
          color: boardColor,
          transparent: true,
          opacity: BOARD_OPACITY,
          // Pushes the faces back so the edges drawn on them do not flicker.
          polygonOffset: true,
          polygonOffsetFactor: 1,
          polygonOffsetUnits: 1,
        }),
      );
      mesh.userData.boardId = board.id;
      const edges = new LineSegments(
        new EdgesGeometry(geometry),
        new LineBasicMaterial({ color: edgeColor }),
      );
      const group = new Group();
      group.add(mesh, edges);
      const center = flatById.get(board.id)!.center;
      const view: BoardView = {
        group,
        mesh,
        edges,
        assembled: assembledPose(project, board),
        flat: { position: new Vector3(center.x, center.y, center.z), quaternion: new Quaternion() },
      };
      this.views.set(board.id, view);
      this.root.add(group);
    }
    this.applyProgress();
  }

  /** Bounds of the boards as currently displayed. */
  bounds(): Box3 {
    const box = new Box3();
    for (const view of this.views.values()) box.expandByObject(view.mesh);
    return box;
  }

  get meshes(): Mesh[] {
    return [...this.views.values()].map((v) => v.mesh);
  }

  highlight(hoveredId: string | undefined, selectedId: string | undefined): void {
    for (const [id, view] of this.views) {
      const mix = id === selectedId ? SELECTED_MIX : id === hoveredId ? HOVER_MIX : 0;
      view.mesh.material.color.copy(boardColor).lerp(accent, mix);
      view.edges.material.color.copy(id === selectedId ? accent : edgeColor);
    }
  }

  /** Tints the face that can be extruded under the pointer. */
  showFace(project: Project, face: Face | undefined): void {
    const board = face && findBoard(project, face.boardId);
    this.faceHighlight.visible = !!board;
    if (!face || !board) return;
    const box = boardBox(project, board);
    const center = boxCenter(box);
    center[face.axis] = (face.sign > 0 ? box.max[face.axis] : box.min[face.axis]) + face.sign * FACE_LIFT;
    const [u, v] = otherAxes(face.axis);
    const normal = axisVector(face.axis).multiplyScalar(face.sign);
    const plane = this.faceHighlight;
    plane.position.set(center.x, center.y, center.z);
    plane.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), normal);
    // Plane local x/y map onto the face axes in an order that depends on the rotation: size it in world space.
    const size = { x: 0, y: 0, z: 0 };
    size[u] = box.max[u] - box.min[u];
    size[v] = box.max[v] - box.min[v];
    const localX = new Vector3(1, 0, 0).applyQuaternion(plane.quaternion);
    const xAxis = dominantAxis(localX);
    plane.scale.set(size[xAxis], size[xAxis === u ? v : u], 1);
  }

  /** Moves the flat-layout animation one step towards `flat`. Returns true while it is running. */
  animate(flat: boolean, deltaSeconds: number, durationSeconds: number): boolean {
    const target = flat ? 1 : 0;
    if (this.progress === target) return false;
    const step = deltaSeconds / durationSeconds;
    this.progress = flat ? Math.min(1, this.progress + step) : Math.max(0, this.progress - step);
    this.applyProgress();
    return true;
  }

  get isFlat(): boolean {
    return this.progress === 1;
  }

  private applyProgress(): void {
    const t = easeInOut(this.progress);
    for (const view of this.views.values()) {
      view.group.position.lerpVectors(view.assembled.position, view.flat.position, t);
      view.group.quaternion.slerpQuaternions(view.assembled.quaternion, view.flat.quaternion, t);
    }
  }
}

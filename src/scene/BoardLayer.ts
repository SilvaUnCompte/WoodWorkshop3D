import {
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
  Quaternion,
  Vector3,
} from 'three';
import { boardBox, boardThickness, boxCenter, widthAxis, type Box } from '../model/boards';
import type { FlatPlacement } from '../model/flatLayout';
import type { Board, Project } from '../model/types';
import { HOVER_MIX, SCENE_COLORS, SELECTED_MIX } from '../theme';
import { axisVector, clearGroup } from './three-utils';

const BOARD_OPACITY = 0.85;
const PATCH_OPACITY = 0.45;
const STRONG_PATCH_OPACITY = 0.9;
/** Thickness (mm) of a highlighted face patch, so it shows above the face. */
const PATCH_THICKNESS = 1;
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
  private readonly patches = new Group();
  private readonly patchGeometry = new BoxGeometry(1, 1, 1);
  private readonly patchMaterial = new MeshBasicMaterial({ transparent: true, depthWrite: false });
  private views = new Map<string, BoardView>();
  private progress = 0;

  rebuild(project: Project, flat: FlatPlacement[]): void {
    this.root.remove(this.patches);
    clearGroup(this.root);
    this.views.clear();
    this.root.add(this.patches);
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

  get meshes(): Mesh[] {
    return [...this.views.values()].map((v) => v.mesh);
  }

  highlight(hoveredId: string | undefined, selectedIds: string[]): void {
    for (const [id, view] of this.views) {
      const selected = selectedIds.includes(id);
      const mix = selected ? SELECTED_MIX : id === hoveredId ? HOVER_MIX : 0;
      view.mesh.material.color.copy(boardColor).lerp(accent, mix);
      view.edges.material.color.copy(selected ? accent : edgeColor);
    }
  }

  /** Tints rectangles lying on board faces (extrudable face under the pointer, joint contacts). */
  showPatches(patches: Box[], strong = false): void {
    this.patches.clear();
    this.patchMaterial.color.set(strong ? SCENE_COLORS.contact : SCENE_COLORS.accent);
    this.patchMaterial.opacity = strong ? STRONG_PATCH_OPACITY : PATCH_OPACITY;
    for (const patch of patches) {
      const mesh = new Mesh(this.patchGeometry, this.patchMaterial);
      const center = boxCenter(patch);
      mesh.position.set(center.x, center.y, center.z);
      // Flat patches get a small thickness so they show on both sides of the face.
      mesh.scale.set(
        Math.max(PATCH_THICKNESS, patch.max.x - patch.min.x),
        Math.max(PATCH_THICKNESS, patch.max.y - patch.min.y),
        Math.max(PATCH_THICKNESS, patch.max.z - patch.min.z),
      );
      this.patches.add(mesh);
    }
  }

  /** Shows only the given boards (all of them when omitted). */
  setVisible(ids?: ReadonlySet<string>): void {
    for (const [id, view] of this.views) view.group.visible = !ids || ids.has(id);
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

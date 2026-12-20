import {
  BoxGeometry,
  BufferGeometry,
  Color,
  EdgesGeometry,
  Group,
  LineBasicMaterial,
  LineSegments,
  Matrix4,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Path,
  Quaternion,
  Shape,
  Vector2,
  Vector3,
} from 'three';
import { solidRegions, solidSpans } from '../model/cutouts';
import { hasGrain } from '../model/defaults';
import { boardBox, boardThickness, boxCenter, findTemplate, widthAxis, type Box } from '../model/boards';
import type { FlatPlacement } from '../model/flatLayout';
import type { Board, Project } from '../model/types';
import { HOVER_MIX, SCENE_COLORS, SELECTED_MIX } from '../theme';
import { axisVector, clearGroup } from './three-utils';

const BOARD_OPACITY = 0.85;
const PATCH_OPACITY = 0.45;
const CONTACT_OPACITY = 0.35;
/** Thickness (mm) of a highlighted face patch, so it shows above the face. */
const PATCH_THICKNESS = 1;
/** Curved cutout outlines are many small segments: only draw the sharp corners. */
const EDGE_THRESHOLD_DEGREES = 20;
const boardColor = new Color(SCENE_COLORS.board);
const edgeColor = new Color(SCENE_COLORS.boardEdge);
const accent = new Color(SCENE_COLORS.accent);
const grainMaterial = new LineBasicMaterial({ color: SCENE_COLORS.grain, transparent: true, opacity: 0.5 });

/** face: extrudable face under the pointer; contact: every joint; selectedContact: solid, on top. */
export type PatchStyle = 'face' | 'contact' | 'selectedContact';

interface Pose {
  position: Vector3;
  quaternion: Quaternion;
}

interface BoardView {
  group: Group;
  mesh: Mesh<BufferGeometry, MeshLambertMaterial>;
  edges: LineSegments<EdgesGeometry, LineBasicMaterial>;
  assembled: Pose;
  flat: Pose;
}

/** Local frame of a board mesh: length along x, thickness along y, width along z. */
export function assembledPose(project: Project, board: Board): Pose & { flipped: boolean } {
  const z = axisVector(widthAxis(board));
  const basis = new Matrix4().makeBasis(axisVector(board.lengthAxis), axisVector(board.thicknessAxis), z);
  // Flip the width axis to keep a proper rotation (the geometry gets mirrored to match).
  const flipped = basis.determinant() < 0;
  if (flipped) basis.makeBasis(axisVector(board.lengthAxis), axisVector(board.thicknessAxis), z.negate());
  const center = boxCenter(boardBox(project, board));
  return {
    position: new Vector3(center.x, center.y, center.z),
    quaternion: new Quaternion().setFromRotationMatrix(basis),
    flipped,
  };
}

/** Distance (mm) between two grain lines drawn on solid wood. */
const GRAIN_SPACING = 12;
/** Lift (mm) of the grain lines above the face. */
const GRAIN_LIFT = 0.3;

/** Thin lines along the length on both large faces, in the mesh frame. */
function grainLines(board: Board, thickness: number, flipped: boolean): LineSegments {
  const positions: number[] = [];
  const lines = Math.max(1, Math.floor(board.width / GRAIN_SPACING));
  for (let i = 1; i < lines; i++) {
    // Slight irregular spacing reads more like wood.
    const v = ((i + 0.3 * Math.sin(i * 2.3)) * board.width) / lines;
    const z = (flipped ? board.width - v : v) - board.width / 2;
    for (const [from, to] of solidSpans(board, v)) {
      for (const y of [thickness / 2 + GRAIN_LIFT, -thickness / 2 - GRAIN_LIFT]) {
        positions.push(from - board.length / 2, y, z, to - board.length / 2, y, z);
      }
    }
  }
  const geometry = new BufferGeometry().setAttribute('position', new Float32BufferAttribute(positions, 3));
  return new LineSegments(geometry, grainMaterial);
}

/** Box, or the board outline extruded with its cutouts, centred like the box. */
export function boardGeometry(board: Board, thickness: number, flipped: boolean): BufferGeometry {
  const { length, width } = board;
  if (!board.cutouts.length) return new BoxGeometry(length, thickness, width);
  const toVector = ([u, v]: [number, number]) => new Vector2(u, flipped ? width - v : v);
  const shapes = solidRegions(board).map(([outer, ...islands]) => {
    const shape = new Shape(outer.map(toVector));
    shape.holes = islands.map((ring) => new Path(ring.map(toVector)));
    return shape;
  });
  // Shape plane (u, v) extruded along z, turned so v follows z and the extrusion follows y.
  return new ExtrudeGeometry(shapes, { depth: thickness, bevelEnabled: false })
    .rotateX(Math.PI / 2)
    .translate(-length / 2, thickness / 2, -width / 2);
}

const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

/** Board meshes, their highlight and the animation between the assembled and the flat layout. */
export class BoardLayer {
  readonly root = new Group();
  private readonly patches = new Group();
  private readonly patchGeometry = new BoxGeometry(1, 1, 1);
  private readonly patchMaterials: Record<PatchStyle, MeshBasicMaterial> = {
    face: new MeshBasicMaterial({
      color: SCENE_COLORS.accent,
      transparent: true,
      opacity: PATCH_OPACITY,
      depthWrite: false,
    }),
    // Contacts lie between two boards: drawn through them, or they would never show.
    contact: new MeshBasicMaterial({
      color: SCENE_COLORS.contact,
      transparent: true,
      opacity: CONTACT_OPACITY,
      depthTest: false,
      depthWrite: false,
    }),
    // Transparent pass with a higher render order: drawn after the see-through boards, over them.
    selectedContact: new MeshBasicMaterial({
      color: SCENE_COLORS.contact,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    }),
  };
  private views = new Map<string, BoardView>();
  private progress = 0;

  rebuild(project: Project, flat: FlatPlacement[]): void {
    this.root.remove(this.patches);
    clearGroup(this.root);
    this.views.clear();
    this.root.add(this.patches);
    const flatById = new Map(flat.map((p) => [p.board.id, p]));
    for (const board of project.boards) {
      const assembled = assembledPose(project, board);
      const geometry = boardGeometry(board, boardThickness(project, board), assembled.flipped);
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
        new EdgesGeometry(geometry, EDGE_THRESHOLD_DEGREES),
        new LineBasicMaterial({ color: edgeColor }),
      );
      const group = new Group();
      group.add(mesh, edges);
      const template = findTemplate(project, board.templateId);
      if (template && hasGrain(template)) {
        group.add(grainLines(board, boardThickness(project, board), assembled.flipped));
      }
      const center = flatById.get(board.id)!.center;
      const view: BoardView = {
        group,
        mesh,
        edges,
        assembled,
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
  showPatches(patches: Box[], style: PatchStyle = 'face'): void {
    this.patches.clear();
    this.addPatches(patches, style);
  }

  addPatches(patches: Box[], style: PatchStyle): void {
    for (const patch of patches) {
      const mesh = new Mesh(this.patchGeometry, this.patchMaterials[style]);
      // Contacts draw over the boards, the selected one last.
      mesh.renderOrder = { face: 0, contact: 1, selectedContact: 2 }[style];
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

import {
  Box3,
  Color,
  Fog,
  GridHelper,
  type Intersection,
  Raycaster,
  Scene,
  Timer,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js';
import { selectedIdsOf, type EditorFields } from '../model/EditorState';
import { boardBox, boardsBox, facePatch } from '../model/boards';
import { selectionBoards, withoutHiddenBoards } from '../model/groups';
import { flatLayout, type FlatPlacement } from '../model/flatLayout';
import { detectJoints, type Joint } from '../model/joints';
import type { Project } from '../model/types';
import { SCENE_COLORS } from '../theme';
import { BoardLayer } from './BoardLayer';
import { CameraRig, type ViewPreset } from './CameraRig';
import { DimensionLayer, type DimensionActions } from './DimensionLayer';
import { addLights } from './three-utils';

const GRID_SIZE = 4000;
/** Fog fades the far grid lines, which would otherwise shimmer. */
const FOG_NEAR = 2500;
const FOG_FAR = 8000;
const GRID_MINOR = 10;
const GRID_MAJOR = 100;
const FLAT_ANIMATION_SECONDS = 0.6;
const EMPTY_SCENE_SIZE = 1000;
/** A click this close (px) to a joint contact selects the joint. */
const JOINT_PICK_PX = 40;
/** Context (mm) kept around a joint the camera focuses on. */
const JOINT_FOCUS_MARGIN = 100;

/** Owns the Three.js renderer, the scene graph and the render loop (rendering only when needed). */
export class SceneManager {
  readonly rig: CameraRig;
  readonly raycaster = new Raycaster();
  private readonly renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  private readonly labelRenderer = new CSS2DRenderer();
  private readonly scene = new Scene();
  private readonly boards = new BoardLayer();
  private readonly dimensions: DimensionLayer;
  private readonly timer = new Timer();
  private readonly container: HTMLElement;
  private project?: Project;
  private editor?: EditorFields;
  private flat: FlatPlacement[] = [];
  private joints: Joint[] = [];
  private needsRender = true;
  private labelsShowFlat = false;
  private pendingFit = false;

  constructor(container: HTMLElement, dimensionActions: DimensionActions) {
    this.container = container;
    this.renderer.setPixelRatio(window.devicePixelRatio);
    container.append(this.renderer.domElement);
    this.labelRenderer.domElement.className = 'label-layer';
    container.append(this.labelRenderer.domElement);
    this.dimensions = new DimensionLayer(dimensionActions);

    this.rig = new CameraRig(this.renderer.domElement);
    this.scene.background = new Color(SCENE_COLORS.background);
    this.scene.fog = new Fog(SCENE_COLORS.background, FOG_NEAR, FOG_FAR);
    addLights(this.scene);
    const minor = new GridHelper(
      GRID_SIZE,
      GRID_SIZE / GRID_MINOR,
      SCENE_COLORS.gridMinor,
      SCENE_COLORS.gridMinor,
    );
    const major = new GridHelper(
      GRID_SIZE,
      GRID_SIZE / GRID_MAJOR,
      SCENE_COLORS.gridMajor,
      SCENE_COLORS.gridMajor,
    );
    minor.position.y = -0.6;
    major.position.y = -0.5;
    this.scene.add(minor, major, this.boards.root, this.dimensions.root);

    new ResizeObserver(() => this.resize()).observe(container);
    this.resize();
    this.loop();
  }

  get canvas(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  requestRender(): void {
    this.needsRender = true;
  }

  setProject(project: Project): void {
    // The scene only knows the boards shown: hidden groups are left out everywhere.
    project = withoutHiddenBoards(project);
    this.project = project;
    this.flat = flatLayout(project);
    this.joints = detectJoints(project);
    this.boards.rebuild(project, this.flat);
    this.applyEditor();
  }

  setEditor(editor: EditorFields): void {
    this.editor = editor;
    this.applyEditor();
  }

  private applyEditor(): void {
    if (!this.editor || !this.project) return;
    const { tab, flat, hoveredId, hoveredFace, hoveredJoint, selectedJoint } = this.editor;
    if (tab === 'joints') {
      const focused = this.joints.filter((j) => j.key === hoveredJoint || j.key === selectedJoint);
      this.boards.highlight(
        undefined,
        focused.flatMap((j) => [j.through.id, j.into.id]),
      );
      this.boards.showPatches(
        this.joints.filter((j) => !focused.includes(j)).map((j) => j.contact),
        'contact',
      );
      this.boards.addPatches(
        focused.map((j) => j.contact),
        'selectedContact',
      );
    } else {
      const selection = selectionBoards(this.project, selectedIdsOf(this.editor));
      const box = boardsBox(this.project, selection);
      this.boards.highlight(
        hoveredId,
        selection.map((b) => b.id),
      );
      this.boards.showPatches(
        !flat && box && hoveredFace ? [facePatch(box, hoveredFace.axis, hoveredFace.sign)] : [],
      );
    }
    this.rebuildLabels();
  }

  private rebuildLabels(): void {
    if (!this.project || !this.editor) return;
    this.labelsShowFlat = this.boards.isFlat;
    this.dimensions.rebuild(this.project, this.editor, this.flat, this.labelsShowFlat);
    this.requestRender();
  }

  setPreset(preset: ViewPreset): void {
    this.rig.setPreset(preset);
    this.requestRender();
  }

  /** Frames the furniture, or the flat layout when it is shown. */
  fit(animate = true): void {
    // The canvas may have just been shown (tab switch): make sure the camera aspect is up to date.
    this.resize();
    if (!this.container.clientWidth) {
      this.pendingFit = true;
      return;
    }
    this.pendingFit = false;
    const box = new Box3();
    const project = this.project;
    if (!this.editor?.flat) {
      // From the model, not the meshes: they may still be moving back from the flat layout.
      for (const board of project?.boards ?? []) {
        const { min, max } = boardBox(project!, board);
        box.expandByPoint(new Vector3(min.x, min.y, min.z)).expandByPoint(new Vector3(max.x, max.y, max.z));
      }
    } else {
      for (const { center, board } of this.flat) {
        box.expandByPoint(new Vector3(center.x - board.length / 2, 0, center.z - board.width / 2));
        box.expandByPoint(new Vector3(center.x + board.length / 2, 0, center.z + board.width / 2));
      }
    }
    if (box.isEmpty())
      box.setFromCenterAndSize(new Vector3(), new Vector3(EMPTY_SCENE_SIZE, 0, EMPTY_SCENE_SIZE));
    this.rig.fit(box, animate);
    this.requestRender();
  }

  /** Frames a joint closely, keeping the viewing angle. */
  focusJoint(key: string): void {
    const joint = this.joints.find((j) => j.key === key);
    if (!joint) return;
    const { min, max } = joint.contact;
    const box = new Box3(new Vector3(min.x, min.y, min.z), new Vector3(max.x, max.y, max.z));
    this.rig.fit(box.expandByScalar(JOINT_FOCUS_MARGIN));
    this.requestRender();
  }

  /** Points the raycaster at the given screen position. */
  aim(clientX: number, clientY: number): void {
    this.scene.updateMatrixWorld();
    const rect = this.canvas.getBoundingClientRect();
    const ndc = new Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(ndc, this.rig.camera);
  }

  /** Joint closest to the board point under the pointer, within a few pixels. */
  pickJoint(clientX: number, clientY: number): string | undefined {
    const hit = this.pickBoard(clientX, clientY);
    if (!hit) return undefined;
    const boardId = hit.object.userData.boardId as string;
    const threshold = JOINT_PICK_PX * this.rig.worldPerPixel(hit.point);
    let best: { key: string; distance: number } | undefined;
    for (const joint of this.joints) {
      if (joint.through.id !== boardId && joint.into.id !== boardId) continue;
      const { min, max } = joint.contact;
      const distance = new Box3(
        new Vector3(min.x, min.y, min.z),
        new Vector3(max.x, max.y, max.z),
      ).distanceToPoint(hit.point);
      if (distance <= threshold && (!best || distance < best.distance)) best = { key: joint.key, distance };
    }
    return best?.key;
  }

  /** Closest board under the pointer. */
  pickBoard(clientX: number, clientY: number): Intersection | undefined {
    this.aim(clientX, clientY);
    return this.raycaster.intersectObjects(this.boards.meshes, false)[0];
  }

  private resize(): void {
    const { clientWidth: width, clientHeight: height } = this.container;
    if (!width || !height) return;
    if (this.pendingFit) requestAnimationFrame(() => this.fit(false));
    this.renderer.setSize(width, height);
    this.labelRenderer.setSize(width, height);
    this.rig.resize(width, height);
    this.requestRender();
  }

  private loop = (time?: number): void => {
    requestAnimationFrame(this.loop);
    this.timer.update(time);
    const delta = this.timer.getDelta();
    const moved = this.rig.update(delta);
    const animating = this.boards.animate(this.editor?.flat ?? false, delta, FLAT_ANIMATION_SECONDS);
    if (this.labelsShowFlat !== this.boards.isFlat) this.rebuildLabels();
    if (!moved && !animating && !this.needsRender) return;
    this.needsRender = false;
    this.renderer.render(this.scene, this.rig.camera);
    this.labelRenderer.render(this.scene, this.rig.camera);
  };
}

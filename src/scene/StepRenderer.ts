import { Color, PerspectiveCamera, Scene, Sphere, Vector3, WebGLRenderer } from 'three';
import { boardBox, type Box } from '../model/boards';
import { flatLayout } from '../model/flatLayout';
import type { Project } from '../model/types';
import { SCENE_COLORS } from '../theme';
import { BoardLayer } from './BoardLayer';
import { addLights } from './three-utils';

const FOV = 35;
const DEG = Math.PI / 180;
/** Same viewing angle as the editor's 3D view. */
const AZIMUTH = 35 * DEG;
const POLAR = 60 * DEG;
const MARGIN = 1.1;

const JPEG_QUALITY = 0.85;

export interface StepView {
  visible: ReadonlySet<string>;
  highlighted: string[];
  contacts: Box[];
}

/** Off-screen renderer drawing the furniture at a given assembly step, as an image. */
export class StepRenderer {
  private readonly renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  private readonly scene = new Scene();
  private readonly boards = new BoardLayer();
  private readonly camera: PerspectiveCamera;

  constructor(project: Project, width: number, height: number) {
    this.renderer.setPixelRatio(window.devicePixelRatio);
    this.renderer.setSize(width, height, false);
    this.scene.background = new Color(SCENE_COLORS.background);
    addLights(this.scene);
    this.scene.add(this.boards.root);
    this.boards.rebuild(project, flatLayout(project));

    // Same framing for every step, so the steps can be compared.
    const points = project.boards.flatMap((b) => {
      const { min, max } = boardBox(project, b);
      return [new Vector3(min.x, min.y, min.z), new Vector3(max.x, max.y, max.z)];
    });
    const sphere = new Sphere().setFromPoints(points);
    this.camera = new PerspectiveCamera(FOV, width / height, 1, 100000);
    const distance = (sphere.radius * MARGIN) / Math.sin((FOV * DEG) / 2);
    this.camera.position.setFromSphericalCoords(distance, POLAR, AZIMUTH).add(sphere.center);
    this.camera.lookAt(sphere.center);
  }

  /** JPEG keeps the PDF small; PNG stays sharp on screen. */
  render(view?: StepView, format: 'png' | 'jpeg' = 'png'): string {
    this.boards.setVisible(view?.visible);
    this.boards.highlight(undefined, view?.highlighted ?? []);
    this.boards.showPatches(view?.contacts ?? [], 'selectedContact');
    this.renderer.render(this.scene, this.camera);
    return this.renderer.domElement.toDataURL(`image/${format}`, JPEG_QUALITY);
  }

  dispose(): void {
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}

import * as THREE from 'three';
import { Box3, PerspectiveCamera, Sphere, Vector3 } from 'three';
import CameraControls from 'camera-controls';
import type { Axis } from '../model/types';
import { dominantAxis } from './three-utils';

CameraControls.install({ THREE });

const { ACTION } = CameraControls;
const FOV = 40;
const DEG = THREE.MathUtils.DEG2RAD;
/** Mouse wheel zoom speed multiplier (camera-controls default feels sluggish). */
const WHEEL_ZOOM_SPEED = 2;
/** Touchpad pinch (ctrl+wheel): many small events, scaled down to feel like the mouse wheel. */
const PINCH_ZOOM_FACTOR = 0.8;
const FIT_PADDING = 0.15;
/** Below this vertical component of the view direction, the floor is seen too grazing to move things on it. */
const GRAZING_SLOPE = 0.35;
/** Share of the view height moved by one arrow key press. */
const PAN_STEP = 0.1;

export type ViewPreset = 'iso' | 'front' | 'side' | 'top';

/** [azimuth, polar] angles in degrees. */
const PRESETS: Record<ViewPreset, [number, number]> = {
  iso: [35, 60],
  front: [0, 90],
  side: [90, 90],
  top: [0, 0.01],
};

/** Perspective camera orbiting around the furniture (left drag: orbit, right drag: pan, wheel: zoom). */
export class CameraRig {
  readonly camera = new PerspectiveCamera(FOV, 1, 1, 100000);
  private readonly controls: CameraControls;
  private viewportHeight = 1;

  constructor(domElement: HTMLElement) {
    // camera-controls turns ctrl+wheel (touchpad pinch) into a FOV zoom: replay it as a plain wheel
    // so the camera moves instead. Capture runs before the controls' own listener.
    domElement.addEventListener(
      'wheel',
      (event) => {
        if (!event.ctrlKey) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        domElement.dispatchEvent(
          new WheelEvent('wheel', {
            deltaY: event.deltaY * PINCH_ZOOM_FACTOR,
            clientX: event.clientX,
            clientY: event.clientY,
            cancelable: true,
          }),
        );
      },
      { capture: true, passive: false },
    );
    this.controls = new CameraControls(this.camera, domElement);
    this.controls.dollySpeed = WHEEL_ZOOM_SPEED;
    this.controls.mouseButtons = {
      left: ACTION.ROTATE,
      middle: ACTION.TRUCK,
      right: ACTION.TRUCK,
      wheel: ACTION.DOLLY,
    };
    this.controls.dollyToCursor = true;
    this.controls.minDistance = 50;
    this.controls.maxDistance = 30000;
    this.controls.setLookAt(1500, 1300, 2200, 300, 200, 0, false);
  }

  setInteractive(enabled: boolean): void {
    this.controls.enabled = enabled;
  }

  resize(width: number, height: number): void {
    this.viewportHeight = height;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  /** Returns true when the camera moved and a new frame is needed. */
  update(deltaSeconds: number): boolean {
    return this.controls.update(deltaSeconds);
  }

  setPreset(preset: ViewPreset, animate = true): void {
    const [azimuth, polar] = PRESETS[preset];
    void this.controls.rotateTo(azimuth * DEG, polar * DEG, animate);
  }

  /** Frames the box without changing the viewing angle (fitToBox would snap to the box faces). */
  fit(box: Box3, animate = true): void {
    const sphere = box.getBoundingSphere(new Sphere());
    sphere.radius *= 1 + FIT_PADDING;
    void this.controls.fitToSphere(sphere, animate);
  }

  /** Pans the view by `dx`, `dy` steps (right, up). */
  pan(dx: number, dy: number): void {
    const step = PAN_STEP * this.worldPerPixel(this.controls.getTarget(new Vector3())) * this.viewportHeight;
    void this.controls.truck(dx * step, -dy * step, true);
  }

  /** Front and side views: the camera looks almost horizontally. */
  looksHorizontally(): boolean {
    return Math.abs(this.camera.getWorldDirection(new Vector3()).y) <= GRAZING_SLOPE;
  }

  /** Floor axis closest to the screen's right, or to "away from the viewer", with its way. */
  screenAxis(direction: 'right' | 'away'): { axis: Axis; sign: 1 | -1 } {
    const vector =
      direction === 'right'
        ? new Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0)
        : this.camera.getWorldDirection(new Vector3());
    vector.y = 0;
    const axis = dominantAxis(vector);
    return { axis, sign: vector[axis] >= 0 ? 1 : -1 };
  }

  /** World length (mm) covered by one screen pixel at `point`. */
  worldPerPixel(point: Vector3): number {
    const distance = this.camera.position.distanceTo(point);
    return (2 * distance * Math.tan((FOV * DEG) / 2)) / this.viewportHeight;
  }
}

import * as THREE from 'three';
import { Box3, PerspectiveCamera, Sphere, Vector3 } from 'three';
import CameraControls from 'camera-controls';

CameraControls.install({ THREE });

const { ACTION } = CameraControls;
const FOV = 40;
const DEG = THREE.MathUtils.DEG2RAD;
/** Mouse wheel zoom speed multiplier (camera-controls default feels sluggish). */
const WHEEL_ZOOM_SPEED = 2;
/** Touchpad pinch (ctrl+wheel): many small events, scaled down to feel like the mouse wheel. */
const PINCH_ZOOM_FACTOR = 0.8;
const FIT_PADDING = 0.15;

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

  /** World length (mm) covered by one screen pixel at `point`. */
  worldPerPixel(point: Vector3): number {
    const distance = this.camera.position.distanceTo(point);
    return (2 * distance * Math.tan((FOV * DEG) / 2)) / this.viewportHeight;
  }
}

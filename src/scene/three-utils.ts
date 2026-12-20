import { AmbientLight, DirectionalLight, type Object3D, Vector3 } from 'three';
import { AXES } from '../model/boards';
import type { Axis } from '../model/types';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';

/** Wraps a DOM element so it follows a 3D position. */
export function cssObject(element: HTMLElement, x: number, y: number, z: number): CSS2DObject {
  const object = new CSS2DObject(element);
  object.position.set(x, y, z);
  return object;
}

/** Removes all children, disposing their GPU resources and CSS2D label nodes. */
export function clearGroup(group: Object3D): void {
  for (const child of [...group.children]) {
    child.traverse((object) => {
      const disposable = object as Object3D & {
        geometry?: { dispose(): void };
        material?: { dispose(): void } | { dispose(): void }[];
      };
      disposable.geometry?.dispose();
      [disposable.material ?? []].flat().forEach((material) => material.dispose());
      // CSS2D labels keep a DOM node that must be removed explicitly.
      (object as Object3D & { element?: HTMLElement }).element?.remove();
    });
    group.remove(child);
  }
}

export const axisVector = (axis: Axis): Vector3 =>
  new Vector3(axis === 'x' ? 1 : 0, axis === 'y' ? 1 : 0, axis === 'z' ? 1 : 0);

/** World axis along which the vector is the longest. */
export function dominantAxis(v: Vector3): Axis {
  return AXES.reduce((best, axis) => (Math.abs(v[axis]) > Math.abs(v[best]) ? axis : best));
}

/** Soft technical lighting: no shadows, two directional lights so every face reads differently. */
export function addLights(scene: Object3D): void {
  const key = new DirectionalLight('#ffffff', 1.6);
  key.position.set(1000, 3000, 2000);
  const fill = new DirectionalLight('#ffffff', 0.5);
  fill.position.set(-2000, 1000, -1000);
  scene.add(new AmbientLight('#ffffff', 1.4), key, fill);
}

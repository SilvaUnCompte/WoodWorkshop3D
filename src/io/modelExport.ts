import type { Project } from '../model/types';
import { buildFurniture } from '../scene/FurnitureModel';
import { clearGroup } from '../scene/three-utils';
import { downloadBlob } from '../utils/download';
import { FILE_BASE_NAME } from './projectFiles';

/** glTF lengths are in metres, the project's in millimetres. */
const MM_TO_M = 0.001;

/** Downloads the boards shown (hidden groups left out), textured and painted, as a GLB file. */
export async function exportModel(project: Project): Promise<void> {
  const { GLTFExporter } = await import('three/addons/exporters/GLTFExporter.js');
  const furniture = buildFurniture(project);
  furniture.scale.setScalar(MM_TO_M);
  const glb = (await new GLTFExporter().parseAsync(furniture, { binary: true })) as ArrayBuffer;
  clearGroup(furniture);
  downloadBlob(new Blob([glb], { type: 'model/gltf-binary' }), `${FILE_BASE_NAME}.glb`);
}

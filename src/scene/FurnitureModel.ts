import {
  Color,
  Float32BufferAttribute,
  Group,
  type Intersection,
  Mesh,
  MeshStandardMaterial,
  Vector3,
} from 'three';
import { boardThickness, findTemplate } from '../model/boards';
import { hasGrain } from '../model/defaults';
import { withoutHiddenBoards } from '../model/groups';
import type { Board, BoardFace, BoardTemplate, Project } from '../model/types';
import { assembledPose, boardGeometry } from './BoardLayer';
import { surfaceTexture, type BoardTextureId } from './textures';
import { dominantAxis } from './three-utils';

/** Look of each material: a wood texture (tinted by the paint), or a plain colour (replaced by the paint). */
const LOOKS: Record<string, { texture?: BoardTextureId; color?: string }> = {
  solidPine: { texture: 'pine' },
  solidOak: { texture: 'oak' },
  plywood: { texture: 'plywood' },
  osb: { texture: 'osb' },
  mdf: { color: '#8c8c8c' },
  melamine: { color: '#efefec' },
};
/** Custom materials: wood when they have a grain, otherwise like MDF. */
const lookOf = (template: BoardTemplate | undefined) =>
  (template && LOOKS[template.material]) ?? (template && hasGrain(template) ? LOOKS.solidPine : LOOKS.mdf);

const WHITE = '#ffffff';
const ROUGHNESS = 0.75;

/** Mesh frame of a board (see `assembledPose`): length along x, thickness along y, width along z. */
const LOCAL_DIMENSIONS = { x: 'length', y: 'thickness', z: 'width' } as const;

/** Board face a mesh-frame normal points to. The width axis is mirrored when the pose is flipped. */
function faceOfNormal(normal: Vector3, flipped: boolean): BoardFace {
  const axis = dominantAxis(normal);
  const positive = normal[axis] > 0 !== (axis === 'z' && flipped);
  return `${LOCAL_DIMENSIONS[axis]}${positive ? '+' : '-'}`;
}

/**
 * Per-vertex colours (the coat of each face over the coat of the board over the material colour) and
 * UVs in millimetres scaled to the texture, with the grain along the board length. The triangles are
 * sorted in two groups: material 0 shows the texture (bare or varnished), material 1 is plain (painted).
 */
function paintedGeometry(
  board: Board,
  thickness: number,
  base: string,
  textureSize: [width: number, height: number],
  flipped: boolean,
) {
  const geometry = boardGeometry(board, thickness, flipped).toNonIndexed();
  geometry.clearGroups();
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const colors: number[] = [];
  const uvs: number[] = [];
  const textured: number[] = [];
  const plain: number[] = [];
  const color = new Color();
  const n = new Vector3();
  for (let i = 0; i < position.count; i++) {
    n.fromBufferAttribute(normal, i);
    const faceCoat = board.paint?.faces?.[faceOfNormal(n, flipped)];
    const coat = faceCoat === null ? undefined : (faceCoat ?? board.paint?.coat);
    color.set(coat?.color ?? base);
    colors.push(color.r, color.g, color.b);
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    const [u, v] = { x: [z, y], y: [x, z], z: [x, y] }[dominantAxis(n)];
    uvs.push(u / textureSize[0], v / textureSize[1]);
    (coat?.finish === 'paint' ? plain : textured).push(i);
  }
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  // Vertices come by whole triangles, all three on the same face: the two lists keep them together.
  geometry.setIndex([...textured, ...plain]);
  geometry.addGroup(0, textured.length, 0);
  geometry.addGroup(textured.length, plain.length, 1);
  return geometry;
}

/** The boards shown (hidden groups left out) as textured, painted meshes, for the Visualization tab and the 3D export. */
export function buildFurniture(project: Project): Group {
  project = withoutHiddenBoards(project);
  const root = new Group();
  for (const board of project.boards) {
    const look = lookOf(findTemplate(project, board.templateId));
    const texture = look.texture ? surfaceTexture(look.texture) : undefined;
    const pose = assembledPose(project, board);
    const geometry = paintedGeometry(
      board,
      boardThickness(project, board),
      look.color ?? WHITE,
      [texture?.width ?? 1, texture?.height ?? 1],
      pose.flipped,
    );
    const mesh = new Mesh(geometry, [
      new MeshStandardMaterial({ map: texture?.texture ?? null, vertexColors: true, roughness: ROUGHNESS }),
      new MeshStandardMaterial({ vertexColors: true, roughness: ROUGHNESS }),
    ]);
    mesh.position.copy(pose.position);
    mesh.quaternion.copy(pose.quaternion);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.name = board.name;
    mesh.userData = { boardId: board.id, flipped: pose.flipped };
    root.add(mesh);
  }
  return root;
}

/** Board and face under a ray hit on a mesh of `buildFurniture`. */
export function hitFace(hit: Intersection): { boardId: string; face: BoardFace } | undefined {
  const { boardId, flipped } = hit.object.userData as { boardId?: string; flipped?: boolean };
  if (!boardId || !hit.face) return undefined;
  return { boardId, face: faceOfNormal(hit.face.normal, flipped ?? false) };
}

import {
  Box3,
  Color,
  DirectionalLight,
  FrontSide,
  Group,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  PCFShadowMap,
  PlaneGeometry,
  Raycaster,
  Scene,
  Timer,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { DEFAULT_ROOM } from '../model/defaults';
import type { BoardFace, Project, Room, RoomSurface } from '../model/types';
import { CameraRig } from './CameraRig';
import { buildFurniture, hitFace } from './FurnitureModel';
import { surfaceTexture } from './textures';
import { clearGroup } from './three-utils';

const WALL_HEIGHT = 2500;
/** Free floor (mm) between the furniture and the right and front walls. */
const RIGHT_GAP = 1500;
const FRONT_GAP = 2500;
/** Free floor (mm) between the left wall and the furniture. */
const SIDE_GAP = 600;
/** Gap (mm) between the furniture back and the wall, so they do not flicker. */
const BACK_GAP = 2;
const BACKGROUND = 0xd9d6d0;
const EMPTY_SIZE = 800;
/** A pointer moving less than this (px) between press and release is a click, not an orbit. */
const CLICK_TOLERANCE = 4;
const SHADOW_MAP = 2048;

export type PickHandler = (boardId: string, face: BoardFace) => void;

/** Plane with UVs in millimetres scaled to the texture, so the pattern keeps its real size. */
function surfaceMesh(width: number, height: number, surface: RoomSurface): Mesh {
  const texture = surfaceTexture(surface.texture);
  const geometry = new PlaneGeometry(width, height);
  const uv = geometry.getAttribute('uv');
  const [sizeU, sizeV] = [texture?.width ?? 1, texture?.height ?? 1];
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * width) / sizeU, (uv.getY(i) * height) / sizeV);
  // Front side only: seen from behind (the camera outside the room), a wall lets the furniture show.
  const material = new MeshStandardMaterial({
    map: texture?.texture ?? null,
    color: surface.color,
    roughness: 0.9,
    side: FrontSide,
  });
  const mesh = new Mesh(geometry, material);
  mesh.receiveShadow = true;
  return mesh;
}

/** The furniture in a room (floor and four walls), with its own renderer and camera. */
export class VisualizationView {
  private readonly renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  private readonly scene = new Scene();
  private readonly content = new Group();
  private readonly sun = new DirectionalLight('#fff6e8', 2.2);
  private readonly rig: CameraRig;
  private readonly timer = new Timer();
  private readonly raycaster = new Raycaster();
  private readonly container: HTMLElement;
  private furniture = new Group();
  private project?: Project;
  private active = false;
  private dirty = false;
  private needsRender = true;
  private box = new Box3();

  constructor(container: HTMLElement, onPick: PickHandler) {
    this.container = container;
    this.renderer.setPixelRatio(window.devicePixelRatio);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    container.append(this.renderer.domElement);
    this.rig = new CameraRig(this.renderer.domElement);

    this.scene.background = new Color(BACKGROUND);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(SHADOW_MAP, SHADOW_MAP);
    this.sun.shadow.bias = -0.0005;
    this.scene.add(new HemisphereLight('#ffffff', '#8a8178', 1.6), this.sun, this.sun.target, this.content);

    this.listenForClicks(onPick);
    new ResizeObserver(() => this.resize()).observe(container);
    this.loop();
  }

  get canvas(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  /** Only the shown tab renders; the scene is rebuilt when it is shown again after a change. */
  setActive(active: boolean): void {
    const shown = active && !this.active;
    this.active = active;
    if (!shown) return;
    this.resize();
    if (this.dirty) this.rebuild();
    this.fit(false);
  }

  setProject(project: Project): void {
    this.project = project;
    if (this.active) this.rebuild();
    else this.dirty = true;
  }

  /** Frames the furniture with some of the room around it. */
  fit(animate = true): void {
    this.rig.setPreset('iso', animate);
    this.rig.fit(this.box.clone().expandByScalar(200), animate);
    this.needsRender = true;
  }

  private rebuild(): void {
    if (!this.project) return;
    this.dirty = false;
    clearGroup(this.content);
    this.furniture = buildFurniture(this.project);
    // Turned around its own centre, then the room is built around it.
    const center = new Box3().setFromObject(this.furniture).getCenter(new Vector3());
    this.furniture.position.set(-center.x, 0, -center.z);
    const turned = new Group().add(this.furniture);
    turned.position.set(center.x, 0, center.z);
    turned.rotation.y = ((this.project.room?.turns ?? 0) * Math.PI) / 2;
    this.content.add(turned);
    this.box.setFromObject(turned);
    if (this.box.isEmpty())
      this.box.setFromCenterAndSize(new Vector3(0, EMPTY_SIZE / 2, 0), new Vector3().setScalar(EMPTY_SIZE));
    this.buildRoom(this.project.room ?? DEFAULT_ROOM);
    this.needsRender = true;
  }

  /** Floor and four walls facing inwards: the back one against the furniture, the left one a little away. */
  private buildRoom(room: Room): void {
    const { min, max } = this.box;
    const [left, right] = [min.x - SIDE_GAP, max.x + RIGHT_GAP];
    const [back, front] = [min.z - BACK_GAP, max.z + FRONT_GAP];
    const [width, depth] = [right - left, front - back];
    const height = Math.max(WALL_HEIGHT, max.y - min.y + SIDE_GAP);
    const [middleX, middleZ] = [left + width / 2, back + depth / 2];

    const floor = surfaceMesh(width, depth, room.floor);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(middleX, min.y, middleZ);
    const wall = (length: number, x: number, z: number, turn: number) => {
      const mesh = surfaceMesh(length, height, room.walls);
      mesh.rotation.y = turn;
      mesh.position.set(x, min.y + height / 2, z);
      return mesh;
    };
    this.content.add(
      floor,
      wall(width, middleX, back, 0),
      wall(width, middleX, front, Math.PI),
      wall(depth, left, middleZ, Math.PI / 2),
      wall(depth, right, middleZ, -Math.PI / 2),
    );

    // Light from the front right, high up; the shadow camera covers the room around the furniture.
    const center = this.box.getCenter(new Vector3());
    const reach = Math.max(max.x - left, max.z - back, height) + SIDE_GAP;
    this.sun.position.set(center.x + reach * 0.8, min.y + reach * 2, center.z + reach * 1.2);
    this.sun.target.position.copy(center);
    Object.assign(this.sun.shadow.camera, {
      left: -reach,
      right: reach,
      top: reach,
      bottom: -reach,
      far: reach * 6,
    });
    this.sun.shadow.camera.updateProjectionMatrix();
  }

  private listenForClicks(onPick: PickHandler): void {
    const canvas = this.renderer.domElement;
    let down: Vector2 | undefined;
    canvas.addEventListener('pointerdown', (event) => {
      down = event.button === 0 ? new Vector2(event.clientX, event.clientY) : undefined;
    });
    canvas.addEventListener('pointerup', (event) => {
      if (!down || down.distanceTo(new Vector2(event.clientX, event.clientY)) > CLICK_TOLERANCE) return;
      const rect = canvas.getBoundingClientRect();
      const ndc = new Vector2(
        ((event.clientX - rect.left) / rect.width) * 2 - 1,
        -((event.clientY - rect.top) / rect.height) * 2 + 1,
      );
      this.raycaster.setFromCamera(ndc, this.rig.camera);
      const hit = this.raycaster.intersectObjects(this.furniture.children, false)[0];
      const picked = hit && hitFace(hit);
      if (picked) onPick(picked.boardId, picked.face);
    });
  }

  private resize(): void {
    const { clientWidth: width, clientHeight: height } = this.container;
    if (!width || !height) return;
    this.renderer.setSize(width, height);
    this.rig.resize(width, height);
    this.needsRender = true;
  }

  private loop = (time?: number): void => {
    requestAnimationFrame(this.loop);
    this.timer.update(time);
    if (!this.active) return;
    const moved = this.rig.update(this.timer.getDelta());
    if (!moved && !this.needsRender) return;
    this.needsRender = false;
    this.renderer.render(this.scene, this.rig.camera);
  };
}

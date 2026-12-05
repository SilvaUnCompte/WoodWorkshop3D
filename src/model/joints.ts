import { AXES, boardBox, boardThickness, otherAxes, type Box } from './boards';
import { solidShare } from './cutouts';
import type { Axis, Board, FastenerKind, JointSetting, Project } from './types';

/** Faces closer than this (mm) are considered in contact. */
const CONTACT_EPSILON = 0.5;
/** One fastener every this many mm along the joint. */
const FASTENER_SPACING = 150;
/** Joints shorter than this get a single fastener. */
const SHORT_JOINT = 60;
/** Margin (mm) kept so a screw never comes out of the receiving board. */
const SCREW_MARGIN = 3;
/** Play (mm) left in a groove so the board slides in. */
const SLIDE_CLEARANCE = 1;
/** Below this share of wood left, a cut out contact is no joint any more. */
const MIN_SHARE = 0.02;
const SCREW_LENGTHS = [12, 16, 20, 25, 30, 35, 40, 45, 50, 60, 70, 80, 100];

/** Contact patch between two boards: a rectangle lying at `coordinate` on `axis`. */
export interface Contact extends Box {
  axis: Axis;
  coordinate: number;
  area: number;
  /** Longest side of the patch, along which the fasteners are spread. */
  length: number;
}

/** Kinds without any hardware to buy. */
const NO_HARDWARE: FastenerKind[] = ['glue', 'slide'];

export interface Fastener {
  kind: Exclude<FastenerKind, 'glue' | 'slide'>;
  /** Size of the reference, e.g. "4 × 45". */
  size: string;
}

/** Groove slide: `slider` gets longer to fit in a groove cut in `grooved`. */
export interface Slide {
  slider: Board;
  grooved: Board;
  depth: number;
  width: number;
}

export interface Joint {
  key: string;
  /** Board the fasteners go through (its large face is in contact). */
  through: Board;
  /** Board receiving the fasteners. */
  into: Board;
  contact: Contact;
  kind: FastenerKind;
  count: number;
  automaticCount: number;
  /** Both boards show the same kind of face: the fasteners can go either way. */
  reversible: boolean;
  fastener?: Fastener;
  slide?: Slide;
}

export const jointKey = (a: string, b: string) => [a, b].sort().join('|');

function contactBetween(a: Box, b: Box): Contact | undefined {
  for (const axis of AXES) {
    const coordinate =
      Math.abs(a.max[axis] - b.min[axis]) < CONTACT_EPSILON
        ? a.max[axis]
        : Math.abs(b.max[axis] - a.min[axis]) < CONTACT_EPSILON
          ? a.min[axis]
          : undefined;
    if (coordinate === undefined) continue;
    const [u, v] = otherAxes(axis);
    const min = { x: 0, y: 0, z: 0 };
    const max = { x: 0, y: 0, z: 0 };
    for (const side of [u, v]) {
      min[side] = Math.max(a.min[side], b.min[side]);
      max[side] = Math.min(a.max[side], b.max[side]);
      if (max[side] - min[side] < CONTACT_EPSILON) return undefined;
    }
    min[axis] = max[axis] = coordinate;
    const sizeU = max[u] - min[u];
    const sizeV = max[v] - min[v];
    return { axis, coordinate, min, max, area: sizeU * sizeV, length: Math.max(sizeU, sizeV) };
  }
  return undefined;
}

/** Fasteners spread along the joint. */
const spacedCount = (length: number) =>
  length < SHORT_JOINT ? 1 : Math.max(2, Math.round(length / FASTENER_SPACING) + 1);

/** Doors: 2 hinges up to 90 cm, 3 up to 160 cm, 4 above. */
const hingeCount = (length: number) => (length <= 900 ? 2 : length <= 1600 ? 3 : 4);

function automaticCount(kind: FastenerKind, length: number): number {
  switch (kind) {
    case 'glue':
    case 'slide':
      return 0;
    case 'hinge':
      return hingeCount(length);
    case 'shelfPin':
      return 2;
    case 'drawerRunner':
      return 1;
    default:
      return spacedCount(length);
  }
}

/** Screw length ≈ 2.5 × the board it goes through, without coming out of the receiving board. */
function screwLength(throughThickness: number, receivingDepth: number): number {
  const wanted = Math.min(throughThickness * 2.5, throughThickness + receivingDepth - SCREW_MARGIN);
  return SCREW_LENGTHS.filter((l) => l <= wanted).at(-1) ?? SCREW_LENGTHS[0];
}

const screwDiameter = (thickness: number) =>
  thickness <= 10 ? 3 : thickness <= 16 ? 3.5 : thickness <= 22 ? 4 : 5;

/** Drawer runners are sold every 50 mm from 250 mm. */
const runnerLength = (length: number) => Math.max(250, Math.floor(length / 50) * 50);

function fastenerSize(
  kind: Fastener['kind'],
  thickness: number,
  receivingDepth: number,
  length: number,
): string {
  switch (kind) {
    case 'screw':
      return `${screwDiameter(thickness)} × ${screwLength(thickness, receivingDepth)}`;
    case 'pocket':
      return thickness >= 15 ? '4 × 32' : '4 × 25';
    case 'dowel':
      return thickness >= 16 ? '8 × 40' : '6 × 30';
    case 'biscuit':
      return thickness >= 15 ? '#20' : '#10';
    case 'camLock':
      return thickness >= 16 ? '15 mm' : '12 mm';
    case 'shelfPin':
      return '5 mm';
    case 'hinge':
      return '35 mm';
    case 'drawerRunner':
      return `${runnerLength(length)} mm`;
  }
}

/** The board showing its edge slides into a groove a third as deep as the other board is thick. */
function slideFor(project: Project, through: Board, into: Board): Slide {
  const depth = Math.max(2, Math.round(boardThickness(project, through) / 3));
  return { slider: into, grooved: through, depth, width: boardThickness(project, into) + SLIDE_CLEARANCE };
}

/** Every pair of boards touching each other, with its fasteners (automatic or chosen by the user). */
export function detectJoints(project: Project): Joint[] {
  const settings = new Map<string, JointSetting>(project.joints.map((s) => [s.key, s]));
  const boxes = project.boards.map((board) => ({ board, box: boardBox(project, board) }));
  const joints: Joint[] = [];
  boxes.forEach((a, i) => {
    for (const b of boxes.slice(i + 1)) {
      const touching = contactBetween(a.box, b.box);
      if (!touching) continue;
      // Cutouts take their share of the patch away.
      const share = Math.min(
        solidShare(a.board, touching, touching.axis),
        solidShare(b.board, touching, touching.axis),
      );
      if (share < MIN_SHARE) continue;
      const contact = { ...touching, area: touching.area * share, length: touching.length * share };
      const aFace = a.board.thicknessAxis === contact.axis;
      const bFace = b.board.thicknessAxis === contact.axis;
      // Fasteners go through the board showing its large face, the thinner one when both do.
      const aThrough =
        aFace && (!bFace || boardThickness(project, a.board) <= boardThickness(project, b.board));
      const key = jointKey(a.board.id, b.board.id);
      const setting = settings.get(key);
      const reversible = aFace === bFace;
      const forward = aThrough || !bFace;
      const [through, into] = forward !== (reversible && !!setting?.reversed) ? [a, b] : [b, a];
      const edgeToEdge = !aFace && !bFace;
      const kind = setting?.kind ?? (edgeToEdge ? 'glue' : 'screw');
      const auto = automaticCount(kind, contact.length);
      const thickness = boardThickness(project, through.board);
      const receivingDepth = into.box.max[contact.axis] - into.box.min[contact.axis];
      const hardware = !NO_HARDWARE.includes(kind);
      joints.push({
        key,
        through: through.board,
        into: into.board,
        contact,
        kind,
        automaticCount: auto,
        reversible,
        count: hardware ? (setting?.count ?? auto) : 0,
        fastener: hardware
          ? {
              kind: kind as Fastener['kind'],
              size: fastenerSize(kind as Fastener['kind'], thickness, receivingDepth, contact.length),
            }
          : undefined,
        slide: kind === 'slide' ? slideFor(project, through.board, into.board) : undefined,
      });
    }
  });
  return joints;
}

/** Stores a user choice for a joint, dropping the entry once it matches the defaults again. */
export function updateJointSetting(project: Project, key: string, patch: Partial<JointSetting>): void {
  let setting = project.joints.find((s) => s.key === key);
  if (!setting) {
    setting = { key };
    project.joints.push(setting);
  }
  Object.assign(setting, patch);
  if (setting.kind === undefined && setting.count === undefined && !setting.reversed) {
    project.joints = project.joints.filter((s) => s !== setting);
  }
}

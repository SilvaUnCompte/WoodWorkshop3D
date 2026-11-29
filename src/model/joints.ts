import { AXES, boardBox, boardThickness, otherAxes, type Box } from './boards';
import type { Axis, Board, FastenerKind, JointSetting, Project } from './types';

/** Faces closer than this (mm) are considered in contact. */
const CONTACT_EPSILON = 0.5;
/** One fastener every this many mm along the joint. */
const FASTENER_SPACING = 150;
/** Joints shorter than this get a single fastener. */
const SHORT_JOINT = 60;
/** Margin (mm) kept so a screw never comes out of the receiving board. */
const SCREW_MARGIN = 3;
const SCREW_LENGTHS = [12, 16, 20, 25, 30, 35, 40, 45, 50, 60, 70, 80, 100];

export const FASTENER_LABELS: Record<FastenerKind, string> = {
  screw: 'Screws',
  pocket: 'Pocket screws',
  dowel: 'Dowels',
  glue: 'Glue only',
};

/** Name of each fastener reference in the shopping list. */
const FASTENER_NAMES: Record<Exclude<FastenerKind, 'glue'>, string> = {
  screw: 'Wood screw',
  pocket: 'Pocket screw',
  dowel: 'Dowel',
};

/** Contact patch between two boards: a rectangle lying at `coordinate` on `axis`. */
export interface Contact extends Box {
  axis: Axis;
  coordinate: number;
  area: number;
  /** Longest side of the patch, along which the fasteners are spread. */
  length: number;
}

export interface Fastener {
  kind: Exclude<FastenerKind, 'glue'>;
  /** Shopping reference, e.g. "Wood screw 4 × 45". */
  reference: string;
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
  fastener?: Fastener;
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

const automaticCount = (length: number) =>
  length < SHORT_JOINT ? 1 : Math.max(2, Math.round(length / FASTENER_SPACING) + 1);

/** Screw length ≈ 2.5 × the board it goes through, without coming out of the receiving board. */
function screwLength(throughThickness: number, receivingDepth: number): number {
  const wanted = Math.min(throughThickness * 2.5, throughThickness + receivingDepth - SCREW_MARGIN);
  return SCREW_LENGTHS.filter((l) => l <= wanted).at(-1) ?? SCREW_LENGTHS[0];
}

const screwDiameter = (thickness: number) =>
  thickness <= 10 ? 3 : thickness <= 16 ? 3.5 : thickness <= 22 ? 4 : 5;

function fastenerFor(
  kind: FastenerKind,
  throughThickness: number,
  receivingDepth: number,
): Fastener | undefined {
  const size = (a: number, b: number) => `${FASTENER_NAMES[kind as Fastener['kind']]} ${a} × ${b}`;
  switch (kind) {
    case 'screw':
      return {
        kind,
        reference: size(screwDiameter(throughThickness), screwLength(throughThickness, receivingDepth)),
      };
    case 'pocket':
      return { kind, reference: size(4, throughThickness >= 15 ? 32 : 25) };
    case 'dowel':
      return { kind, reference: throughThickness >= 16 ? size(8, 40) : size(6, 30) };
    case 'glue':
      return undefined;
  }
}

/** Every pair of boards touching each other, with its fasteners (automatic or chosen by the user). */
export function detectJoints(project: Project): Joint[] {
  const settings = new Map<string, JointSetting>(project.joints.map((s) => [s.key, s]));
  const boxes = project.boards.map((board) => ({ board, box: boardBox(project, board) }));
  const joints: Joint[] = [];
  boxes.forEach((a, i) => {
    for (const b of boxes.slice(i + 1)) {
      const contact = contactBetween(a.box, b.box);
      if (!contact) continue;
      const aFace = a.board.thicknessAxis === contact.axis;
      const bFace = b.board.thicknessAxis === contact.axis;
      // Fasteners go through the board showing its large face, the thinner one when both do.
      const aThrough =
        aFace && (!bFace || boardThickness(project, a.board) <= boardThickness(project, b.board));
      const [through, into] = aThrough || !bFace ? [a, b] : [b, a];
      const edgeToEdge = !aFace && !bFace;
      const key = jointKey(a.board.id, b.board.id);
      const setting = settings.get(key);
      const kind = setting?.kind ?? (edgeToEdge ? 'glue' : 'screw');
      const auto = kind === 'glue' ? 0 : automaticCount(contact.length);
      const throughThickness = boardThickness(project, through.board);
      const receivingDepth = into.box.max[contact.axis] - into.box.min[contact.axis];
      joints.push({
        key,
        through: through.board,
        into: into.board,
        contact,
        kind,
        automaticCount: auto,
        count: kind === 'glue' ? 0 : (setting?.count ?? auto),
        fastener: fastenerFor(kind, throughThickness, receivingDepth),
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
  if (setting.kind === undefined && setting.count === undefined) {
    project.joints = project.joints.filter((s) => s !== setting);
  }
}

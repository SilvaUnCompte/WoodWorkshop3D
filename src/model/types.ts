/** All lengths are in millimetres. World axes: x right, y up, z towards the viewer. */
export type Axis = 'x' | 'y' | 'z';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/** Reusable kind of board (material + thickness), defined in the Preparation tab. */
export interface BoardTemplate {
  id: string;
  name: string;
  material: string;
  thickness: number;
  /** Offered when creating a board in the editor. */
  enabled: boolean;
  /** Standard template shipped with the app (cannot be deleted). */
  builtin: boolean;
  /** Price per m² of sheet, in the user's currency. */
  price?: number;
  /** Size of the sheets or planks sold (mm), for the cutting plan. Default from the material. */
  sheet?: { length: number; width: number };
  /** Visible grain along the board length: no rotation when cutting. Default from the material. */
  grain?: boolean;
}

/** 2D point in board coordinates: `u` along the length, `v` along the width, from the min corner. */
export type Point2 = [u: number, v: number];
/** Closed polygon, first point not repeated at the end. */
export type Ring = Point2[];
/** Hole through a board: outer ring, then the rings of the wood islands left inside it. */
export type Cutout = Ring[];

/** Face of a board: the min (-) or max (+) side along its thickness, length or width. */
export type BoardFace = `${'thickness' | 'length' | 'width'}${'+' | '-'}`;

/** Paint covers the material with a plain colour; varnish tints it, the wood grain still showing. */
export type Finish = 'paint' | 'varnish';

/** Colour (#rrggbb) and finish applied in the Visualization tab. */
export interface Coat {
  color: string;
  finish: Finish;
}

/** Coat of the whole board, then of single faces over it (null: left bare on a painted board). */
export interface BoardPaint {
  coat?: Coat;
  faces?: Partial<Record<BoardFace, Coat | null>>;
}

/**
 * Axis-aligned board. Its thickness comes from the template; `thicknessAxis` and `lengthAxis`
 * say along which world axes the thickness and the length lie (the width takes the last one).
 */
export interface Board {
  id: string;
  name: string;
  templateId: string;
  length: number;
  width: number;
  /** Corner with the smallest coordinates. */
  origin: Vec3;
  thicknessAxis: Axis;
  lengthAxis: Axis;
  cutouts: Cutout[];
  /** Group the board belongs to, at the root when omitted. */
  groupId?: string;
  /** Not shown in the editor (still counted in the estimates). */
  hidden?: boolean;
  paint?: BoardPaint;
}

/** Named set of boards and groups, transformed and shown or hidden together. */
export interface BoardGroup {
  id: string;
  name: string;
  /** Group containing this one, at the root when omitted. */
  parentId?: string;
  hidden?: boolean;
}

export const FIXED_KINDS = ['screw', 'pocket', 'dowel', 'biscuit', 'glue'] as const;
export const REMOVABLE_KINDS = ['camLock', 'shelfPin', 'slide', 'hinge', 'drawerRunner'] as const;
export type FastenerKind = (typeof FIXED_KINDS)[number] | (typeof REMOVABLE_KINDS)[number];

/** User choices for the joint between two boards (the joint itself is detected from the geometry). */
export interface JointSetting {
  /** Ids of the two boards, sorted, joined by '|'. */
  key: string;
  kind?: FastenerKind;
  /** Overrides the automatic fastener count. */
  count?: number;
  /** Fasteners go the other way (only when both boards show the same kind of face). */
  reversed?: boolean;
}

/** Floor or walls of the Visualization room: a texture id and a colour (#rrggbb) tinting it. */
export interface RoomSurface {
  texture: string;
  color: string;
}

export interface Room {
  floor: RoomSurface;
  walls: RoomSurface;
  /** Quarter turns of the furniture around the vertical, counterclockwise seen from above (0 to 3). */
  turns?: number;
}

export type RoomPart = 'floor' | 'walls';

export interface Project {
  schemaVersion: number;
  templates: BoardTemplate[];
  boards: Board[];
  groups: BoardGroup[];
  joints: JointSetting[];
  /** Saw blade width (mm) lost between two pieces. */
  kerf: number;
  /** Room the furniture is shown in, in the Visualization tab. Default room when omitted. */
  room?: Room;
}

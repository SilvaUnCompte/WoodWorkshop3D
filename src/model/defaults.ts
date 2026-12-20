import type { BoardTemplate, Project, Room } from './types';

export const SCHEMA_VERSION = 1;

/** Common thicknesses (mm) found in DIY stores. Materials are translation keys (`material.*`). */
const STANDARD_BOARDS: [material: string, thicknesses: number[]][] = [
  ['solidPine', [18, 22, 27]],
  ['solidOak', [20, 27]],
  ['plywood', [5, 10, 15, 18]],
  ['mdf', [10, 16, 19]],
  ['melamine', [16, 19]],
  ['osb', [12, 18]],
];

export function standardTemplates(): BoardTemplate[] {
  return STANDARD_BOARDS.flatMap(([material, thicknesses]) =>
    thicknesses.map((thickness) => ({
      id: `std-${material.toLowerCase()}-${thickness}`,
      name: material,
      material,
      thickness,
      enabled: false,
      builtin: true,
    })),
  );
}

export const DEFAULT_KERF = 3;
/** Sizes sold in DIY stores: large sheets, or planks for solid wood. */
const DEFAULT_SHEETS: Record<string, { length: number; width: number }> = {
  solidPine: { length: 2400, width: 200 },
  solidOak: { length: 2000, width: 200 },
  plywood: { length: 2500, width: 1220 },
  mdf: { length: 2440, width: 1220 },
  melamine: { length: 2800, width: 2070 },
  osb: { length: 2500, width: 1250 },
};
const OTHER_SHEET = DEFAULT_SHEETS.plywood;
const GRAINED_MATERIALS = ['solidPine', 'solidOak'];

export const sheetSize = (template: BoardTemplate) =>
  template.sheet ?? DEFAULT_SHEETS[template.material] ?? OTHER_SHEET;

export const hasGrain = (template: BoardTemplate) =>
  template.grain ?? GRAINED_MATERIALS.includes(template.material);

/** Textures offered for the room of the Visualization tab (`visualization.textures.*`). */
export const FLOOR_TEXTURES = ['plain', 'parquet', 'tiles', 'concrete', 'carpet'] as const;
export const WALL_TEXTURES = ['plain', 'plaster', 'brick', 'stripes', 'panelling'] as const;
export type TextureId = (typeof FLOOR_TEXTURES)[number] | (typeof WALL_TEXTURES)[number];

export const DEFAULT_ROOM: Room = {
  floor: { texture: 'parquet', color: '#ffffff' },
  walls: { texture: 'plain', color: '#e8e4dc' },
};

export function createProject(): Project {
  return {
    schemaVersion: SCHEMA_VERSION,
    templates: standardTemplates(),
    boards: [],
    groups: [],
    joints: [],
    kerf: DEFAULT_KERF,
  };
}

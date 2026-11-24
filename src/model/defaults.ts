import type { BoardTemplate, Project } from './types';

export const SCHEMA_VERSION = 1;

/** Common thicknesses (mm) found in French DIY stores. */
const STANDARD_BOARDS: [material: string, thicknesses: number[]][] = [
  ['Pin massif', [18, 22, 27]],
  ['Chêne massif', [20, 27]],
  ['Contreplaqué', [5, 10, 15, 18]],
  ['MDF', [10, 16, 19]],
  ['Mélaminé', [16, 19]],
  ['OSB', [12, 18]],
];

export function standardTemplates(): BoardTemplate[] {
  return STANDARD_BOARDS.flatMap(([material, thicknesses]) =>
    thicknesses.map((thickness) => ({
      id: `std-${material.normalize('NFD').replace(/\W/g, '').toLowerCase()}-${thickness}`,
      name: material,
      material,
      thickness,
      enabled: false,
      builtin: true,
    })),
  );
}

export function createProject(): Project {
  return { schemaVersion: SCHEMA_VERSION, templates: standardTemplates(), boards: [] };
}

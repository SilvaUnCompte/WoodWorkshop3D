import type { BoardTemplate, Project } from './types';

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

export function createProject(): Project {
  return { schemaVersion: SCHEMA_VERSION, templates: standardTemplates(), boards: [], joints: [] };
}

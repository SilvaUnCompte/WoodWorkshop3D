import { findTemplate } from './boards';
import { hasGrain, sheetSize } from './defaults';
import { cutSizes } from './estimates';
import type { Joint } from './joints';
import type { BoardTemplate, Project } from './types';
import { packGuillotine, type Cut } from '../utils/guillotine';

/** Piece placed on a sheet; x runs along the sheet length (and its grain). */
export interface PlacedPiece {
  name: string;
  x: number;
  y: number;
  /** Size along the sheet length. */
  length: number;
  width: number;
  /** The board grain (its length) runs along the sheet length. */
  grainAlong: boolean;
}

export interface CuttingPlan {
  template: BoardTemplate;
  sheet: { length: number; width: number };
  grain: boolean;
  sheets: { pieces: PlacedPiece[]; cuts: Cut[] }[];
  /** Boards too large for the sheet. */
  oversized: string[];
  /** Share (0 to 1) of the sheets bought that ends up in pieces. */
  usage: number;
}

interface Piece {
  name: string;
  /** Along the sheet length. */
  width: number;
  height: number;
  /** The board length is the piece height before any rotation. */
  lengthAlongHeight: boolean;
}

const fits = (piece: Piece, sheet: { length: number; width: number }, rotate: boolean) =>
  (piece.width <= sheet.length && piece.height <= sheet.width) ||
  (rotate && piece.height <= sheet.length && piece.width <= sheet.width);

/**
 * Places the boards of each template on the sheets sold with guillotine cuts only (straight cuts
 * from edge to edge, as with a saw), the saw kerf between pieces. Grained boards keep their length along the sheet length.
 */
export function cuttingPlans(project: Project, joints: Joint[]): CuttingPlan[] {
  const sizes = cutSizes(project, joints);
  const byTemplate = new Map<string, Piece[]>();
  for (const board of project.boards) {
    const template = findTemplate(project, board.templateId)!;
    const { length, width, turned } = sizes.get(board.id)!;
    const grain = hasGrain(template);
    // Grained: the board length goes along the sheet length.
    const [w, h] = grain && turned ? [width, length] : [length, width];
    const piece = { name: board.name, width: w, height: h, lengthAlongHeight: grain ? false : turned };
    byTemplate.set(template.id, [...(byTemplate.get(template.id) ?? []), piece]);
  }
  return project.templates.flatMap((template) => {
    const pieces = byTemplate.get(template.id);
    if (!pieces) return [];
    const sheet = sheetSize(template);
    const grain = hasGrain(template);
    const fitting = pieces.filter((p) => fits(p, sheet, !grain));
    const oversized = pieces.filter((p) => !fits(p, sheet, !grain)).map((p) => p.name);
    const packed = packGuillotine({ width: sheet.length, height: sheet.width }, fitting, {
      kerf: project.kerf,
      allowRotation: !grain,
    });
    const sheets = packed.map(({ placements, cuts }) => ({
      cuts,
      pieces: placements.map(({ item, x, y, width, height, rotated }): PlacedPiece => ({
        name: item.name,
        x,
        y,
        length: width,
        width: height,
        grainAlong: item.lengthAlongHeight === rotated,
      })),
    }));
    const used = sheets.flatMap((s) => s.pieces).reduce((sum, p) => sum + p.length * p.width, 0);
    const bought = sheets.length * sheet.length * sheet.width;
    return [{ template, sheet, grain, sheets, oversized, usage: bought ? used / bought : 0 }];
  });
}

import { MaxRectsPacker, Rectangle } from 'maxrects-packer';
import { findTemplate } from './boards';
import { hasGrain, sheetSize } from './defaults';
import { cutSizes } from './estimates';
import type { Joint } from './joints';
import type { BoardTemplate, Project } from './types';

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
  sheets: PlacedPiece[][];
  /** Boards too large for the sheet. */
  oversized: string[];
  /** Share (0 to 1) of the sheets bought that ends up in pieces. */
  usage: number;
}

interface PieceData {
  name: string;
  /** Board length along the rectangle width before any rotation. */
  lengthAlongWidth: boolean;
}

/**
 * Places the boards of each template on the sheets sold (MaxRects packing, saw kerf as padding).
 * Grained boards keep their length along the sheet length.
 */
export function cuttingPlans(project: Project, joints: Joint[]): CuttingPlan[] {
  const sizes = cutSizes(project, joints);
  const byTemplate = new Map<string, Rectangle[]>();
  for (const board of project.boards) {
    const template = findTemplate(project, board.templateId)!;
    const { length, width, turned } = sizes.get(board.id)!;
    const grain = hasGrain(template);
    // Grained: the board length goes along the sheet length, so the rectangle follows it.
    const [w, h] = grain && turned ? [width, length] : [length, width];
    const rect = new Rectangle(w, h, 0, 0, false, !grain);
    rect.data = { name: board.name, lengthAlongWidth: grain ? false : turned } satisfies PieceData;
    byTemplate.set(template.id, [...(byTemplate.get(template.id) ?? []), rect]);
  }
  return project.templates.flatMap((template) => {
    const rects = byTemplate.get(template.id);
    if (!rects) return [];
    const sheet = sheetSize(template);
    const grain = hasGrain(template);
    const packer = new MaxRectsPacker<Rectangle>(sheet.length, sheet.width, project.kerf, {
      smart: false,
      pot: false,
      square: false,
      allowRotation: !grain,
    });
    packer.addArray(rects);
    const oversized: string[] = [];
    const sheets: PlacedPiece[][] = [];
    for (const bin of packer.bins) {
      if (bin.rects.some((r) => r.oversized)) {
        oversized.push(...bin.rects.map((r) => (r.data as PieceData).name));
        continue;
      }
      sheets.push(
        bin.rects.map((r) => {
          const data = r.data as PieceData;
          return {
            name: data.name,
            x: r.x,
            y: r.y,
            length: r.width,
            width: r.height,
            grainAlong: data.lengthAlongWidth === r.rot,
          };
        }),
      );
    }
    const used = sheets.flat().reduce((sum, p) => sum + p.length * p.width, 0);
    const bought = sheets.length * sheet.length * sheet.width;
    return [{ template, sheet, grain, sheets, oversized, usage: bought ? used / bought : 0 }];
  });
}

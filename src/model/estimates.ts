import { boardThickness, findTemplate } from './boards';
import type { Joint } from './joints';
import type { BoardTemplate, Project } from './types';

const MM2_PER_M2 = 1_000_000;

/** Shown as tooltips and in the exported report. */
export const AREA_EXPLANATIONS = {
  board:
    'Boards seen as flat sheets: length × width of each board, one face only. ' +
    'This is the amount of material to buy.',
  paint:
    'Boards seen as volumes: all 6 faces of each board (both sides and the edges), minus the faces ' +
    'hidden against another board. This is the surface to paint or varnish, for one coat.',
};

export interface CutItem {
  /** Longest side first. */
  length: number;
  width: number;
  thickness: number;
  names: string[];
}

export interface CutGroup {
  template: BoardTemplate;
  items: CutItem[];
  /** Board area of the group, m². */
  area: number;
}

export interface Estimates {
  cutList: CutGroup[];
  /** Fastener reference -> quantity. */
  fasteners: [reference: string, quantity: number][];
  /** Boards seen as 2D sheets: one face each, m². */
  boardArea: number;
  /** Every visible face of the furniture: the 6 faces of each board minus the faces hidden by joints, m². */
  paintArea: number;
}

export function computeEstimates(project: Project, joints: Joint[]): Estimates {
  const groups = new Map<string, CutGroup>();
  let paint = 0;
  for (const board of project.boards) {
    const template = findTemplate(project, board.templateId)!;
    const thickness = boardThickness(project, board);
    const [length, width] = [board.length, board.width].sort((a, b) => b - a);
    const group = groups.get(template.id) ?? { template, items: [], area: 0 };
    groups.set(template.id, group);
    const same = group.items.find((i) => i.length === length && i.width === width);
    if (same) same.names.push(board.name);
    else group.items.push({ length, width, thickness, names: [board.name] });
    group.area += (length * width) / MM2_PER_M2;
    paint += 2 * (length * width + length * thickness + width * thickness);
  }
  // A contact hides a patch on both boards.
  for (const joint of joints) paint -= 2 * joint.contact.area;

  const fasteners = new Map<string, number>();
  for (const { fastener, count } of joints) {
    if (fastener) fasteners.set(fastener.reference, (fasteners.get(fastener.reference) ?? 0) + count);
  }
  const templateOrder = project.templates.map((t) => t.id);
  const cutList = [...groups.values()]
    .sort((a, b) => templateOrder.indexOf(a.template.id) - templateOrder.indexOf(b.template.id))
    .map((g) => ({ ...g, items: g.items.sort((a, b) => b.length * b.width - a.length * a.width) }));
  return {
    cutList,
    fasteners: [...fasteners].sort(([a], [b]) => a.localeCompare(b)),
    boardArea: cutList.reduce((sum, g) => sum + g.area, 0),
    paintArea: paint / MM2_PER_M2,
  };
}

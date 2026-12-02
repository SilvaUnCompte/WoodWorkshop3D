import { boardThickness, dimensionOn, findTemplate } from './boards';
import { solidStats } from './cutouts';
import type { Fastener, Joint } from './joints';
import type { BoardTemplate, Project } from './types';

const MM2_PER_M2 = 1_000_000;

export interface CutItem {
  /** Longest side first. */
  length: number;
  width: number;
  thickness: number;
  names: string[];
  /** Longer than in the 3D model, to fit in a groove slide. */
  adjusted: boolean;
}

export interface CutGroup {
  template: BoardTemplate;
  items: CutItem[];
  /** Board area of the group, m². */
  area: number;
}

export interface Estimates {
  cutList: CutGroup[];
  fasteners: [fastener: Fastener, quantity: number][];
  /** Boards seen as 2D sheets: one face each, m². */
  boardArea: number;
  /** Every visible face of the furniture: the 6 faces of each board minus the faces hidden by joints, m². */
  paintArea: number;
}

export function computeEstimates(project: Project, joints: Joint[]): Estimates {
  const groups = new Map<string, CutGroup>();
  let paint = 0;
  const sizes = cutSizes(project, joints);
  for (const board of project.boards) {
    const template = findTemplate(project, board.templateId)!;
    const thickness = boardThickness(project, board);
    const { length, width, adjusted } = sizes.get(board.id)!;
    const group = groups.get(template.id) ?? { template, items: [], area: 0 };
    groups.set(template.id, group);
    const same = group.items.find((i) => i.length === length && i.width === width);
    if (same) same.names.push(board.name);
    else group.items.push({ length, width, thickness, names: [board.name], adjusted });
    group.area += (length * width) / MM2_PER_M2;
    paint += 2 * (length * width + length * thickness + width * thickness);
    // Cutouts remove wood from both faces and add the inner edges.
    const solid = solidStats(board);
    paint -= 2 * (board.length * board.width - solid.area);
    paint += (solid.perimeter - 2 * (board.length + board.width)) * thickness;
  }
  // A contact hides a patch on both boards.
  for (const joint of joints) paint -= 2 * joint.contact.area;

  const fasteners = new Map<string, [Fastener, number]>();
  for (const { fastener, count } of joints) {
    if (!fastener || !count) continue;
    const key = `${fastener.kind} ${fastener.size}`;
    fasteners.set(key, [fastener, (fasteners.get(key)?.[1] ?? 0) + count]);
  }
  const templateOrder = project.templates.map((t) => t.id);
  const cutList = [...groups.values()]
    .sort((a, b) => templateOrder.indexOf(a.template.id) - templateOrder.indexOf(b.template.id))
    .map((g) => ({ ...g, items: g.items.sort((a, b) => b.length * b.width - a.length * a.width) }));
  return {
    cutList,
    fasteners: [...fasteners].sort(([a], [b]) => a.localeCompare(b)).map(([, entry]) => entry),
    boardArea: cutList.reduce((sum, g) => sum + g.area, 0),
    paintArea: paint / MM2_PER_M2,
  };
}

export interface CutSize {
  /** Longest side first. */
  length: number;
  width: number;
  /** Longer than in the 3D model, to fit in a groove slide. */
  adjusted: boolean;
}

/** Size to cut each board to, by board id: the 3D size plus the part hidden in groove slides. */
export function cutSizes(project: Project, joints: Joint[]): Map<string, CutSize> {
  const extra = new Map(project.boards.map((b) => [b.id, { length: 0, width: 0 }]));
  for (const { slide, contact } of joints) {
    if (!slide) continue;
    const dimension = dimensionOn(slide.slider, contact.axis);
    if (dimension !== 'thickness') extra.get(slide.slider.id)![dimension] += slide.depth;
  }
  return new Map(
    project.boards.map((board) => {
      const added = extra.get(board.id)!;
      const [length, width] = [board.length + added.length, board.width + added.width].sort((a, b) => b - a);
      return [board.id, { length, width, adjusted: added.length + added.width > 0 }];
    }),
  );
}

/**
 * Guillotine sheet cutting: every cut goes straight from one edge of a part to the other, as with a
 * circular or panel saw. Implements the guillotine heuristics of J. Jylänki, "A thousand ways to pack
 * the bin" (2010), runs every combination of them and keeps the best layout.
 */

export interface Size {
  width: number;
  height: number;
}

interface Rect extends Size {
  x: number;
  y: number;
}

export interface Placement<T> extends Rect {
  item: T;
  /** Turned a quarter: `width` and `height` are swapped compared to the input. */
  rotated: boolean;
}

/** Saw cut, in cutting order: from (x1, y1) to (x2, y2). */
export interface Cut {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface PackedSheet<T> {
  placements: Placement<T>[];
  cuts: Cut[];
  /** Offcuts left. */
  free: Rect[];
}

export interface PackOptions {
  /** Width lost to the blade between two parts. */
  kerf: number;
  allowRotation: boolean;
}

type Sort = (a: Size, b: Size) => number;
type Selection = (free: Rect, width: number, height: number) => number;
type Split = (free: Rect, width: number, height: number) => boolean;

const area = (r: Size) => r.width * r.height;
const longSide = (r: Size) => Math.max(r.width, r.height);
const shortSide = (r: Size) => Math.min(r.width, r.height);

const SORTS: Sort[] = [
  (a, b) => area(b) - area(a),
  (a, b) => longSide(b) - longSide(a) || shortSide(b) - shortSide(a),
  (a, b) => shortSide(b) - shortSide(a) || longSide(b) - longSide(a),
  (a, b) => b.width + b.height - (a.width + a.height),
  (a, b) => b.width - a.width || b.height - a.height,
  (a, b) => b.height - a.height || b.width - a.width,
];

/** Lower is better. */
const SELECTIONS: Selection[] = [
  (free, w, h) => area(free) - w * h,
  (free, w, h) => Math.min(free.width - w, free.height - h),
  (free, w, h) => Math.max(free.width - w, free.height - h),
];

/** True: the first cut is horizontal (the part below spans the whole free width). */
const SPLITS: Split[] = [
  (f, w, h) => f.width - w <= f.height - h,
  (f, w, h) => f.width - w > f.height - h,
  (f, w, h) => (f.width - w) * h <= w * (f.height - h),
  (f, w, h) => (f.width - w) * h > w * (f.height - h),
  (f) => f.width <= f.height,
  (f) => f.width > f.height,
];

function pack<T extends Size>(
  sheet: Size,
  items: T[],
  options: PackOptions,
  select: Selection,
  splitHorizontally: Split,
): PackedSheet<T>[] {
  const { kerf } = options;
  const sheets: PackedSheet<T>[] = [];
  for (const item of items) {
    const orientations: [number, number, boolean][] = [[item.width, item.height, false]];
    if (options.allowRotation && item.width !== item.height)
      orientations.push([item.height, item.width, true]);
    let best:
      { sheet: PackedSheet<T>; index: number; width: number; height: number; rotated: boolean } | undefined;
    let bestScore = Infinity;
    for (const target of sheets) {
      target.free.forEach((free, index) => {
        for (const [width, height, rotated] of orientations) {
          if (width > free.width || height > free.height) continue;
          const score = select(free, width, height);
          if (score < bestScore) {
            bestScore = score;
            best = { sheet: target, index, width, height, rotated };
          }
        }
      });
    }
    if (!best) {
      const fresh: PackedSheet<T> = { placements: [], cuts: [], free: [{ x: 0, y: 0, ...sheet }] };
      const [width, height, rotated] = orientations.find(([w, h]) => w <= sheet.width && h <= sheet.height)!;
      sheets.push(fresh);
      best = { sheet: fresh, index: 0, width, height, rotated };
    }
    const { width, height, rotated } = best;
    const target = best.sheet;
    const free = target.free.splice(best.index, 1)[0];
    target.placements.push({ x: free.x, y: free.y, width, height, rotated, item });
    const rightWidth = free.width - width - kerf;
    const bottomHeight = free.height - height - kerf;
    const horizontal = splitHorizontally(free, width, height);
    const right: Rect = {
      x: free.x + width + kerf,
      y: free.y,
      width: rightWidth,
      height: horizontal ? height : free.height,
    };
    const bottom: Rect = {
      x: free.x,
      y: free.y + height + kerf,
      width: horizontal ? free.width : width,
      height: bottomHeight,
    };
    const cutBelow = (span: number) => ({
      x1: free.x,
      y1: free.y + height,
      x2: free.x + span,
      y2: free.y + height,
    });
    const cutRight = (span: number) => ({
      x1: free.x + width,
      y1: free.y,
      x2: free.x + width,
      y2: free.y + span,
    });
    const cuts = horizontal
      ? [bottomHeight > 0 && cutBelow(free.width), rightWidth > 0 && cutRight(height)]
      : [rightWidth > 0 && cutRight(free.height), bottomHeight > 0 && cutBelow(width)];
    target.cuts.push(...cuts.filter((cut): cut is Cut => !!cut));
    target.free.push(...[right, bottom].filter((r) => r.width > 0 && r.height > 0));
  }
  return sheets;
}

/** Fewest sheets, then the largest offcut on the last sheet, then the fewest cuts. */
function better<T>(a: PackedSheet<T>[], b: PackedSheet<T>[]): boolean {
  if (a.length !== b.length) return a.length < b.length;
  const offcut = (sheets: PackedSheet<T>[]) => Math.max(0, ...(sheets.at(-1)?.free.map(area) ?? []));
  if (offcut(a) !== offcut(b)) return offcut(a) > offcut(b);
  const cuts = (sheets: PackedSheet<T>[]) => sheets.reduce((sum, s) => sum + s.cuts.length, 0);
  return cuts(a) < cuts(b);
}

/**
 * Packs the items on as few sheets as possible. Every item must fit on a sheet (rotated if allowed).
 * x runs along `sheet.width`.
 */
export function packGuillotine<T extends Size>(
  sheet: Size,
  items: T[],
  options: PackOptions,
): PackedSheet<T>[] {
  let best: PackedSheet<T>[] = [];
  for (const sort of SORTS) {
    const sorted = [...items].sort(sort);
    for (const select of SELECTIONS) {
      for (const split of SPLITS) {
        const result = pack(sheet, sorted, options, select, split);
        if (!best.length || better(result, best)) best = result;
      }
    }
  }
  return best;
}

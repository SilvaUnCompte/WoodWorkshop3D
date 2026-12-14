import { t } from '../i18n';
import { templateLabel } from '../i18n/labels';
import type { CuttingPlan } from '../model/cutting';
import { hasGrain } from '../model/defaults';
import type { Store } from '../model/Store';
import type { BoardTemplate } from '../model/types';
import { el } from '../utils/dom';
import { inlineInput } from './form';

const SVG_NS = 'http://www.w3.org/2000/svg';
/** Width (px) of the longest sheet drawing. */
const SHEET_MAX_PX = 640;
/** Pieces narrower than this (px) get no name. */
const MIN_LABEL_PX = 14;
/** Pieces at least this tall (px) show their size under their name. */
const TWO_LINES_PX = 28;
/** Approximate width (px) of a label character. */
const CHAR_PX = 6.2;

function svgElement<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attributes: Record<string, string | number>,
): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, String(value));
  return node;
}

/** Faint lines inside a rectangle showing the wood grain, along x unless `vertical`. */
export function grainPattern(
  x: number,
  y: number,
  width: number,
  height: number,
  vertical = false,
): SVGPathElement {
  const step = 4;
  let d = '';
  if (vertical) for (let u = x + step / 2; u < x + width; u += step) d += `M${u},${y + 1}V${y + height - 1}`;
  else for (let v = y + step / 2; v < y + height; v += step) d += `M${x + 1},${v}H${x + width - 1}`;
  return svgElement('path', { d, class: 'grain' });
}

function sheetDrawing(plan: CuttingPlan, sheet: CuttingPlan['sheets'][number], scale: number): SVGSVGElement {
  const { length, width } = plan.sheet;
  // Shrinks with the column; sheets keep their relative sizes.
  const svg = svgElement('svg', {
    viewBox: `0 0 ${length * scale + 2} ${width * scale + 2}`,
    width: `${(length * scale * 100) / SHEET_MAX_PX}%`,
  });
  // Never drawn larger than its natural size, so the labels keep their size.
  svg.style.maxWidth = `${length * scale + 2}px`;
  svg.append(
    svgElement('rect', { x: 1, y: 1, width: length * scale, height: width * scale, class: 'sheet' }),
  );
  for (const piece of sheet.pieces) {
    const [x, y, w, h] = [
      1 + piece.x * scale,
      1 + piece.y * scale,
      piece.length * scale,
      piece.width * scale,
    ];
    const group = svgElement('g', {});
    const title = svgElement('title', {});
    title.textContent = `${piece.name} · ${piece.length} × ${piece.width}`;
    group.append(title, svgElement('rect', { x, y, width: w, height: h, class: 'piece' }));
    if (plan.grain) group.append(grainPattern(x, y, w, h, !piece.grainAlong));
    if (Math.min(w, h) >= MIN_LABEL_PX) {
      const size = `${piece.length} × ${piece.width}`;
      const line = (text: string, dy: number, className = 'piece-label') => {
        const label = svgElement('text', { x: x + w / 2, y: y + h / 2 + dy, class: className });
        label.textContent = text;
        group.append(label);
      };
      if (h >= TWO_LINES_PX) {
        line(piece.name, -6);
        line(size, 7, 'piece-label piece-size');
      } else {
        const inline = `${piece.name} · ${size}`;
        line(inline.length * CHAR_PX < w ? inline : piece.name, 0);
      }
    }
    svg.append(group);
  }
  const cuts = sheet.cuts.map(
    ({ x1, y1, x2, y2 }) => `M${1 + x1 * scale},${1 + y1 * scale}L${1 + x2 * scale},${1 + y2 * scale}`,
  );
  svg.append(svgElement('path', { d: cuts.join(''), class: 'cut-line' }));
  return svg;
}

function planGroup(store: Store, plan: CuttingPlan, scale: number): HTMLElement {
  const edit = (recipe: (template: BoardTemplate) => void) =>
    store.update((project) => {
      const target = project.templates.find((tpl) => tpl.id === plan.template.id);
      if (target) recipe(target);
    });
  const sizeInput = (side: 'length' | 'width') =>
    inlineInput(
      plan.sheet[side],
      (value) => edit((tpl) => (tpl.sheet = { ...plan.sheet, [side]: Number(value) })),
      {
        type: 'number',
        min: '1',
        className: 'sheet-input',
      },
    );
  const grain = el('input', { type: 'checkbox', checked: hasGrain(plan.template) });
  grain.addEventListener('change', () => edit((tpl) => (tpl.grain = grain.checked)));
  return el(
    'div',
    { className: 'plan-group' },
    el(
      'div',
      { className: 'plan-header' },
      el('strong', { textContent: templateLabel(plan.template) }),
      el('span', { className: 'muted', textContent: t('plan.sheet') }),
      sizeInput('length'),
      el('span', { className: 'muted', textContent: '×' }),
      sizeInput('width'),
      el('span', { className: 'muted', textContent: 'mm' }),
      el('label', { className: 'plan-grain', title: t('plan.grainTitle') }, grain, t('plan.grain')),
      el('span', {
        className: 'plan-summary',
        textContent: t('plan.summary', {
          count: plan.sheets.length,
          usage: Math.round(plan.usage * 100),
          cuts: plan.sheets.reduce((sum, sheet) => sum + sheet.cuts.length, 0),
        }),
      }),
    ),
    plan.oversized.length
      ? el('p', {
          className: 'plan-warning',
          textContent: t('plan.oversized', { names: plan.oversized.join(', ') }),
        })
      : null,
    el('div', { className: 'plan-sheets' }, ...plan.sheets.map((sheet) => sheetDrawing(plan, sheet, scale))),
  );
}

/** Cutting plan section of the Estimates tab: saw kerf, then the sheets of each template. */
export function cuttingPlanSection(store: Store, plans: CuttingPlan[]): HTMLElement[] {
  const longest = Math.max(1, ...plans.map((p) => p.sheet.length));
  const scale = SHEET_MAX_PX / longest;
  return [
    el(
      'div',
      { className: 'section-header' },
      el('h2', { textContent: t('plan.title') }),
      el(
        'label',
        { className: 'kerf', title: t('plan.kerfTitle') },
        t('plan.kerf'),
        inlineInput(store.state.kerf, (value) => store.update((p) => (p.kerf = Number(value))), {
          type: 'number',
          min: '0',
          step: '0.5',
          className: 'sheet-input',
        }),
        'mm',
      ),
    ),
    el('p', { className: 'muted panel-hint', textContent: t('plan.hint') }),
    ...plans.map((plan) => planGroup(store, plan, scale)),
  ];
}

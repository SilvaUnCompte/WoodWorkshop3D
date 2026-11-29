import { templateLabel } from '../model/boards';
import { AREA_EXPLANATIONS, computeEstimates, type CutGroup, type Estimates } from '../model/estimates';
import { detectJoints } from '../model/joints';
import type { Store } from '../model/Store';
import { el } from '../utils/dom';
import { formatArea } from '../utils/format';

/** Width (px) of the longest board in the cut list drawings. */
const DRAWING_MAX_PX = 160;

function tile(label: string, value: string, tooltip?: string): HTMLElement {
  return el(
    'div',
    { className: 'tile' },
    el(
      'span',
      { className: 'tile-label' },
      label,
      tooltip
        ? el('span', { className: 'info', tabIndex: 0, dataset: { tip: tooltip }, textContent: 'i' })
        : null,
    ),
    el('span', { className: 'tile-value', textContent: value }),
  );
}

function boardDrawing(length: number, width: number, scale: number): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const w = Math.max(2, length * scale);
  const h = Math.max(2, width * scale);
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('width', String(w + 2));
  svg.setAttribute('height', String(h + 2));
  const rect = document.createElementNS(ns, 'rect');
  Object.entries({ x: 1, y: 1, width: w, height: h }).forEach(([k, v]) => rect.setAttribute(k, String(v)));
  svg.append(rect);
  return svg;
}

function cutGroup(group: CutGroup, scale: number): HTMLElement {
  return el(
    'div',
    { className: 'cut-group' },
    el(
      'h3',
      {},
      templateLabel(group.template),
      el('span', { className: 'muted', textContent: ` · ${formatArea(group.area)}` }),
    ),
    ...group.items.map((item) =>
      el(
        'div',
        { className: 'cut-item' },
        el('div', { className: 'cut-drawing' }, boardDrawing(item.length, item.width, scale)),
        el('span', { className: 'cut-size', textContent: `${item.length} × ${item.width}` }),
        el('span', { className: 'cut-qty', textContent: `× ${item.names.length}` }),
        el('span', { className: 'cut-names muted', textContent: item.names.join(', ') }),
      ),
    ),
  );
}

function render(estimates: Estimates, boardCount: number): HTMLElement[] {
  const longest = Math.max(1, ...estimates.cutList.flatMap((g) => g.items.map((i) => i.length)));
  const scale = DRAWING_MAX_PX / longest;
  const fastenerTotal = estimates.fasteners.reduce((sum, [, n]) => sum + n, 0);
  return [
    el(
      'div',
      { className: 'tiles' },
      tile('Boards', String(boardCount)),
      tile('Board area', formatArea(estimates.boardArea), AREA_EXPLANATIONS.board),
      tile('Paint area', formatArea(estimates.paintArea), AREA_EXPLANATIONS.paint),
      tile('Fasteners', String(fastenerTotal)),
    ),
    el('h2', { textContent: 'Cut list' }),
    estimates.cutList.length
      ? el('div', { className: 'cut-list' }, ...estimates.cutList.map((g) => cutGroup(g, scale)))
      : el('p', { className: 'muted', textContent: 'No board yet.' }),
    el('h2', { textContent: 'Fasteners' }),
    estimates.fasteners.length
      ? el(
          'ul',
          { className: 'fastener-list' },
          ...estimates.fasteners.map(([reference, quantity]) =>
            el(
              'li',
              {},
              el('span', { textContent: reference }),
              el('span', { className: 'cut-qty', textContent: `× ${quantity}` }),
            ),
          ),
        )
      : el('p', { className: 'muted', textContent: 'No fastener: no joint, or glue only.' }),
  ];
}

/** Estimates tab: cut list, fasteners and areas. */
export function createEstimatesPage(store: Store, actions: { exportCsv(): void }): HTMLElement {
  const content = el('div');
  const update = () => {
    const project = store.state;
    content.replaceChildren(
      ...render(computeEstimates(project, detectJoints(project)), project.boards.length),
    );
  };
  store.onChange(update);
  update();
  return el(
    'section',
    { className: 'page estimates' },
    el(
      'header',
      { className: 'page-header' },
      el('h1', { textContent: 'Estimates' }),
      el('button', {
        className: 'tool-button',
        textContent: 'Cut list (CSV)',
        title: 'For a spreadsheet or a cutting optimiser',
        onclick: actions.exportCsv,
      }),
    ),
    content,
  );
}

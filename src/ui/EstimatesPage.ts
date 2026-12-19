import { t } from '../i18n';
import { fastenerLabel, templateLabel } from '../i18n/labels';
import { cuttingPlans, type CuttingPlan } from '../model/cutting';
import { hasGrain } from '../model/defaults';
import { computeEstimates, type CutGroup, type Estimates } from '../model/estimates';
import { detectJoints } from '../model/joints';
import type { EditorState } from '../model/EditorState';
import { childBoards, childGroups, OUTSIDE_GROUPS, scopedProject } from '../model/groups';
import type { Store } from '../model/Store';
import type { Cutout, Project } from '../model/types';
import { el } from '../utils/dom';
import { formatArea, formatPrice } from '../utils/format';
import { cuttingPlanSection, grainPattern } from './CuttingPlanView';

/** Width (px) of the longest board in the cut list drawings. */
const DRAWING_MAX_PX = 160;

interface EstimatesActions {
  exportCsv(): void;
  openManual(): void;
}

function tile(label: string, value: string, tooltip?: string, onClick?: () => void): HTMLElement {
  return el(
    'div',
    { className: onClick ? 'tile link' : 'tile', onclick: onClick ?? null },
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

/** Board outline drawn to scale. */
export function boardDrawing(
  length: number,
  width: number,
  scale: number,
  cutouts: Cutout[] = [],
  grain?: 'length' | 'width',
): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const w = Math.max(2, length * scale);
  const h = Math.max(2, width * scale);
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('width', String(w + 2));
  svg.setAttribute('height', String(h + 2));
  const rect = document.createElementNS(ns, 'rect');
  Object.entries({ x: 1, y: 1, width: w, height: h }).forEach(([k, v]) => rect.setAttribute(k, String(v)));
  svg.append(rect);
  if (grain) svg.append(grainPattern(1, 1, w, h, grain === 'width'));
  for (const cutout of cutouts) {
    const path = document.createElementNS(ns, 'path');
    const d = cutout.map(
      (ring) => 'M' + ring.map(([u, v]) => `${1 + u * scale},${1 + v * scale}`).join('L') + 'Z',
    );
    path.setAttribute('d', d.join(''));
    path.setAttribute('class', 'cutout');
    svg.append(path);
  }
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
      el('span', {
        className: 'muted',
        textContent: ` · ${formatArea(group.area)}${group.cost === undefined ? '' : ` · ${formatPrice(group.cost)}`}`,
      }),
    ),
    ...group.items.map((item) =>
      el(
        'div',
        { className: 'cut-item' },
        el(
          'div',
          { className: 'cut-drawing' },
          boardDrawing(
            item.length,
            item.width,
            scale,
            item.cutouts,
            hasGrain(group.template) ? (item.turned ? 'width' : 'length') : undefined,
          ),
        ),
        el('span', {
          className: 'cut-size',
          textContent: `${item.length} × ${item.width}${item.adjusted ? ' *' : ''}`,
          title: item.adjusted ? t('estimates.adjusted') : '',
        }),
        el('span', { className: 'cut-qty', textContent: `× ${item.names.length}` }),
        el('span', { className: 'cut-names muted', textContent: item.names.join(', ') }),
      ),
    ),
  );
}

/** Toggles picking the root groups the estimates cover; "All" when none is picked. Hidden without groups. */
function scopePicker(project: Project, editor: EditorState): HTMLElement | null {
  if (!project.groups.length) return null;
  const scope = editor.state.estimateScope;
  const options: [key: string, label: string][] = childGroups(project).map((g) => [g.id, g.name]);
  if (childBoards(project).length) options.push([OUTSIDE_GROUPS, t('estimates.outsideGroups')]);
  const toggle = (text: string, active: boolean, onClick: () => void) =>
    el('button', {
      className: active ? 'tool-button active' : 'tool-button',
      textContent: text,
      onclick: onClick,
    });
  return el(
    'div',
    { className: 'scope-picker' },
    toggle(t('estimates.allGroups'), !scope, () => editor.set({ estimateScope: undefined })),
    ...options.map(([key, label]) =>
      toggle(label, !!scope?.includes(key), () => {
        const next = scope?.includes(key) ? scope.filter((k) => k !== key) : [...(scope ?? []), key];
        editor.set({ estimateScope: next.length ? next : undefined });
      }),
    ),
  );
}

function render(
  store: Store,
  project: Project,
  estimates: Estimates,
  plans: CuttingPlan[],
): (Node | string)[] {
  const boardCount = project.boards.length;
  const sheetCount = plans.reduce((sum, p) => sum + p.sheets.length, 0);
  const planSection = plans.length ? cuttingPlanSection(store, plans) : [];
  const longest = Math.max(1, ...estimates.cutList.flatMap((g) => g.items.map((i) => i.length)));
  const scale = DRAWING_MAX_PX / longest;
  const fastenerTotal = estimates.fasteners.reduce((sum, [, n]) => sum + n, 0);
  const adjusted = estimates.cutList.some((g) => g.items.some((i) => i.adjusted));
  return [
    el(
      'div',
      { className: 'tiles' },
      tile(t('estimates.boards'), String(boardCount)),
      tile(t('estimates.boardArea'), formatArea(estimates.boardArea), t('estimates.boardAreaHelp')),
      tile(t('estimates.paintArea'), formatArea(estimates.paintArea), t('estimates.paintAreaHelp')),
      tile(t('estimates.fasteners'), String(fastenerTotal)),
      tile(t('plan.sheets'), String(sheetCount), t('plan.sheetsHelp'), () =>
        planSection[0]?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
      ),
      estimates.cost === undefined
        ? null
        : tile(t('estimates.cost'), formatPrice(estimates.cost), t('estimates.costHelp')),
    ),
    el(
      'div',
      { className: 'estimates-columns' },
      el(
        'div',
        {},
        el('h2', { textContent: t('estimates.cutList') }),
        estimates.cutList.length
          ? el('div', { className: 'cut-list' }, ...estimates.cutList.map((g) => cutGroup(g, scale)))
          : el('p', { className: 'muted', textContent: t('estimates.noBoard') }),
        adjusted ? el('p', { className: 'muted footnote', textContent: `* ${t('estimates.adjusted')}` }) : '',
        el('h2', { textContent: t('estimates.fasteners') }),
        estimates.fasteners.length
          ? el(
              'ul',
              { className: 'fastener-list' },
              ...estimates.fasteners.map(([fastener, quantity]) =>
                el(
                  'li',
                  {},
                  el('span', { textContent: fastenerLabel(fastener) }),
                  el('span', { className: 'cut-qty', textContent: `× ${quantity}` }),
                ),
              ),
            )
          : el('p', { className: 'muted', textContent: t('estimates.noFastener') }),
      ),
      el('div', {}, ...planSection),
    ),
  ];
}

/** Estimates tab: cut list, fasteners and areas. */
export function createEstimatesPage(
  store: Store,
  editor: EditorState,
  actions: EstimatesActions,
): HTMLElement {
  const content = el('div');
  const update = () => {
    const project = scopedProject(store.state, editor.state.estimateScope);
    const joints = detectJoints(project);
    content.replaceChildren(
      scopePicker(store.state, editor) ?? '',
      ...render(store, project, computeEstimates(project, joints), cuttingPlans(project, joints)),
    );
  };
  store.onChange(update);
  let scope = editor.state.estimateScope;
  editor.onChange((state) => {
    if (state.estimateScope === scope) return;
    scope = state.estimateScope;
    update();
  });
  update();
  return el(
    'section',
    { className: 'page estimates' },
    el(
      'header',
      { className: 'page-header' },
      el('h1', { textContent: t('estimates.title') }),
      el(
        'div',
        { className: 'header-actions' },
        el('button', {
          className: 'tool-button',
          textContent: t('estimates.csv'),
          title: t('estimates.csvTitle'),
          onclick: actions.exportCsv,
        }),
        el('button', {
          className: 'tool-button primary',
          textContent: t('estimates.manual'),
          title: t('estimates.manualTitle'),
          onclick: actions.openManual,
        }),
      ),
    ),
    content,
  );
}

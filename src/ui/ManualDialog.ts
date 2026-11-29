import { t } from '../i18n';
import type { Project } from '../model/types';
import { StepRenderer } from '../scene/StepRenderer';
import { el } from '../utils/dom';
import { boardDrawing } from './EstimatesPage';
import { buildManual, type ManualStep } from './manualSteps';

const IMAGE_SIZE = { width: 900, height: 600 };
/** Width (px) of the longest board in the cutting step drawings. */
const DRAWING_MAX_PX = 140;

function stepVisual(
  step: ManualStep,
  renderer: StepRenderer,
  cache: Map<ManualStep, string>,
): HTMLElement | null {
  if (step.drawings) {
    const scale = DRAWING_MAX_PX / Math.max(...step.drawings.map((d) => d.length));
    return el(
      'div',
      { className: 'manual-drawings' },
      ...step.drawings.map((d) =>
        el(
          'figure',
          {},
          boardDrawing(d.length, d.width, scale),
          el('figcaption', { textContent: `${d.label} · ${d.length} × ${d.width}` }),
        ),
      ),
    );
  }
  if (!step.view) return null;
  let src = cache.get(step);
  if (!src) {
    src = renderer.render(step.view === 'all' ? undefined : step.view);
    cache.set(step, src);
  }
  return el('img', { className: 'manual-image', src, alt: step.title });
}

/** Full-screen step-by-step build guide (arrow keys to navigate, Escape to close). */
export function openManual(project: Project): void {
  const steps = buildManual(project);
  const renderer = new StepRenderer(project, IMAGE_SIZE.width, IMAGE_SIZE.height);
  const images = new Map<ManualStep, string>();
  let current = 0;

  const toc = el('ol', { className: 'manual-toc' });
  const counter = el('span', { className: 'muted mono' });
  const main = el('div', { className: 'manual-main' });
  const previous = el('button', { className: 'tool-button', textContent: t('manual.previous') });
  const next = el('button', { className: 'tool-button primary', textContent: t('manual.next') });
  const overlay = el(
    'div',
    { className: 'manual-overlay' },
    el(
      'div',
      { className: 'manual' },
      el(
        'header',
        {},
        el('h1', { textContent: t('manual.title') }),
        counter,
        el('button', { className: 'tool-button', textContent: t('manual.close'), onclick: () => close() }),
      ),
      el('div', { className: 'manual-body' }, toc, main),
      el('footer', {}, previous, next),
    ),
  );

  const show = (index: number) => {
    current = Math.max(0, Math.min(steps.length - 1, index));
    const step = steps[current];
    counter.textContent = steps.length ? t('manual.step', { n: current + 1, total: steps.length }) : '';
    toc.querySelectorAll('li').forEach((li, i) => li.classList.toggle('active', i === current));
    previous.disabled = current === 0;
    next.disabled = current >= steps.length - 1;
    if (!step) {
      main.replaceChildren(el('p', { className: 'muted', textContent: t('manual.empty') }));
      return;
    }
    main.replaceChildren(
      el('h2', { textContent: `${current + 1}. ${step.title}` }),
      el(
        'div',
        { className: 'manual-step' },
        stepVisual(step, renderer, images),
        el(
          'div',
          { className: 'manual-text' },
          ...step.blocks.map((block) =>
            el(
              'div',
              { className: 'manual-block' },
              block.heading ? el('h3', { textContent: block.heading }) : null,
              el('ul', {}, ...block.lines.map((line) => el('li', { textContent: line }))),
            ),
          ),
        ),
      ),
    );
  };

  // Captures the keys so the editor shortcuts stay quiet while the manual is open.
  const onKey = (event: KeyboardEvent) => {
    event.stopPropagation();
    if (event.key === 'ArrowRight') show(current + 1);
    else if (event.key === 'ArrowLeft') show(current - 1);
    else if (event.key === 'Escape') close();
  };
  const close = () => {
    window.removeEventListener('keydown', onKey, true);
    renderer.dispose();
    overlay.remove();
  };

  toc.append(...steps.map((step, i) => el('li', { textContent: step.title, onclick: () => show(i) })));
  previous.onclick = () => show(current - 1);
  next.onclick = () => show(current + 1);
  window.addEventListener('keydown', onKey, true);
  document.body.append(overlay);
  show(0);
}

import { el } from '../utils/dom';

/**
 * `open`: shown as is; `opening` / `closing`: unfolds in 0.2 s / folds in 0.1 s;
 * `openingAfterClose`: unfolds once a fold started at the same time is over (see style.css).
 */
export type Fold = 'open' | 'opening' | 'openingAfterClose' | 'closing';

/** Wraps content that can unfold or fold its height; a folding wrapper removes itself at the end. */
export function collapsible(content: HTMLElement, fold: Fold): HTMLElement {
  // The inner box has no padding of its own, so that it can fold down to nothing.
  const wrapper = el('div', { className: `collapsible ${fold}` }, el('div', {}, content));
  if (fold === 'closing') wrapper.addEventListener('animationend', () => wrapper.remove(), { once: true });
  return wrapper;
}

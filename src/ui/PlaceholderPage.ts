import { el } from '../utils/dom';

/** Page of a tab that is not built yet. */
export function createPlaceholderPage(title: string, description: string): HTMLElement {
  return el(
    'section',
    { className: 'page placeholder' },
    el('h1', { textContent: title }),
    el('p', { textContent: description }),
  );
}

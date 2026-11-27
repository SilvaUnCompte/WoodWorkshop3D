import { el } from '../utils/dom';

const DURATION_MS = 4000;

/** Short message at the top of the screen. */
export function toast(message: string, kind: 'info' | 'error' = 'info'): void {
  const node = el('div', { className: `toast ${kind}`, textContent: message });
  document.body.append(node);
  setTimeout(() => node.remove(), DURATION_MS);
}

import { el } from '../utils/dom';

/**
 * Full-screen modal. It captures the keyboard so the editor shortcuts stay quiet while it is open.
 * Returns the function closing it.
 */
export function openOverlay(
  dialog: HTMLElement,
  onKey: (event: KeyboardEvent) => void,
  onClose?: () => void,
): () => void {
  const overlay = el('div', { className: 'overlay' }, dialog);
  const capture = (event: KeyboardEvent) => {
    event.stopPropagation();
    onKey(event);
  };
  window.addEventListener('keydown', capture, true);
  document.body.append(overlay);
  return () => {
    window.removeEventListener('keydown', capture, true);
    overlay.remove();
    onClose?.();
  };
}

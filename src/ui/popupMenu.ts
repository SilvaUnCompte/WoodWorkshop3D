/**
 * Menu built in `slot` when `toggle` opens it, closed by a press outside `slot` and `button`.
 * `toggle()` flips the menu, `toggle(true)` opens it or rebuilds it with fresh content.
 */
export function popupMenu(
  button: HTMLElement,
  slot: HTMLElement,
  build: (close: () => void) => HTMLElement,
): { toggle: (open?: boolean) => void; isOpen: () => boolean } {
  let open = false;
  const toggle = (next = !open) => {
    open = next;
    slot.replaceChildren(open ? build(() => toggle(false)) : '');
  };
  document.addEventListener('pointerdown', (event) => {
    const target = event.target as Node;
    if (open && !slot.contains(target) && !button.contains(target)) toggle(false);
  });
  return { toggle, isOpen: () => open };
}

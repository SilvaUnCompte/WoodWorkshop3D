import type { BoardCommands } from '../editing/commands';
import { TABS, type EditorState } from '../model/EditorState';
import { treeOrder, withoutHiddenBoards } from '../model/groups';
import type { Store } from '../model/Store';
import type { CameraRig, ViewPreset } from '../scene/CameraRig';
import { openHelp } from './HelpDialog';

const VIEW_KEYS: Record<string, ViewPreset> = { q: 'iso', f: 'front', s: 'side', t: 'top' };

interface ViewActions {
  setPreset(preset: ViewPreset): void;
  fit(): void;
  pan(dx: number, dy: number): void;
  screenAxis: CameraRig['screenAxis'];
  looksHorizontally(): boolean;
}

/** Arrow keys: [screen x, screen y] steps. */
const ARROWS: Record<string, [number, number]> = {
  arrowleft: [-1, 0],
  arrowright: [1, 0],
  arrowup: [0, 1],
  arrowdown: [0, -1],
};
/** Distance (mm) an arrow key moves the selection, or with Alt for fine moves. */
const ARROW_STEP = 10;
const FINE_ARROW_STEP = 1;

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLInputElement ||
  target instanceof HTMLTextAreaElement ||
  target instanceof HTMLSelectElement;

/** All keyboard shortcuts live here. */
export function registerShortcuts(
  store: Store,
  editor: EditorState,
  commands: BoardCommands,
  view: ViewActions,
): void {
  // Shift held shows the distances around the selection. Not while typing: Shift also types digits.
  const showSpacing = (event: KeyboardEvent, show: boolean) => {
    if (event.key === 'Shift' && !isTyping(event.target)) editor.set({ showSpacing: show });
  };
  window.addEventListener('keydown', (event) => showSpacing(event, true));
  window.addEventListener('keyup', (event) => showSpacing(event, false));
  window.addEventListener('blur', () => editor.set({ showSpacing: false }));

  window.addEventListener('keydown', (event) => {
    const target = event.target;
    if (isTyping(target)) return;
    const key = event.key.toLowerCase();
    const ctrl = event.ctrlKey || event.metaKey;
    const tabIndex = Number(event.key) - 1;
    const inEditor = editor.state.tab === 'editor';
    const editing = inEditor && !editor.state.flat;

    if (ctrl && key === 'z') {
      if (event.shiftKey) store.redo();
      else store.undo();
    } else if (ctrl && key === 'y') {
      store.redo();
    } else if (!ctrl && tabIndex >= 0 && tabIndex < TABS.length) {
      editor.set({ tab: TABS[tabIndex] });
    } else if (inEditor && !ctrl && key in VIEW_KEYS) {
      view.setPreset(VIEW_KEYS[key]);
    } else if (inEditor && key === 'home') {
      view.fit();
    } else if (inEditor && !ctrl && key === 'p') {
      editor.toggleFlat();
    } else if (editing && ctrl && key === 'd') {
      commands.duplicate();
    } else if (editing && ctrl && key === 'c') {
      commands.copy();
    } else if (editing && ctrl && key === 'v') {
      commands.paste();
    } else if (editing && ctrl && key === 'a') {
      // Every board shown, in the order of the panel, instead of the page text.
      const shown = new Set(withoutHiddenBoards(store.state).boards.map((b) => b.id));
      editor.selectAll(treeOrder(store.state).filter((id) => shown.has(id)));
    } else if (editing && ctrl && key === 'g') {
      if (event.shiftKey) commands.ungroup();
      else commands.group();
    } else if (editing && !ctrl && key === 'r') {
      commands.rotate(event.shiftKey ? 'x' : 'y');
    } else if (editing && (key === 'delete' || key === 'backspace')) {
      commands.remove();
    } else if (inEditor && key in ARROWS) {
      const [dx, dy] = ARROWS[key];
      if (!editing || !editor.selectedIds.length) {
        view.pan(dx, dy);
      } else {
        // One axis per press, like a drag: left / right along the floor axis facing the screen's right;
        // up / down away from or towards the viewer, or vertically with Ctrl or in front / side views.
        const step = event.altKey ? FINE_ARROW_STEP : ARROW_STEP;
        const vertical = ctrl || view.looksHorizontally();
        const { axis, sign } =
          dx !== 0
            ? view.screenAxis('right')
            : vertical
              ? { axis: 'y' as const, sign: 1 }
              : view.screenAxis('away');
        commands.moveBy(axis, sign * (dx || dy) * step);
      }
    } else if (event.key === '?') {
      openHelp();
    } else if (key === 'escape') {
      editor.set({ selectedId: undefined, extraSelected: [], selectedJoint: undefined, flat: false });
    } else {
      return;
    }
    event.preventDefault();
  });
}

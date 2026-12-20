import type { BoardCommands } from '../editing/commands';
import { TABS, type EditorState } from '../model/EditorState';
import { treeOrder, withoutHiddenBoards } from '../model/groups';
import type { Store } from '../model/Store';
import type { ViewPreset } from '../scene/CameraRig';
import { openHelp } from './HelpDialog';

const VIEW_KEYS: Record<string, ViewPreset> = { q: 'iso', f: 'front', s: 'side', t: 'top' };

interface ViewActions {
  setPreset(preset: ViewPreset): void;
  fit(): void;
}

/** All keyboard shortcuts live here. */
export function registerShortcuts(
  store: Store,
  editor: EditorState,
  commands: BoardCommands,
  view: ViewActions,
): void {
  window.addEventListener('keydown', (event) => {
    const target = event.target;
    if (
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement ||
      target instanceof HTMLSelectElement
    ) {
      return;
    }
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

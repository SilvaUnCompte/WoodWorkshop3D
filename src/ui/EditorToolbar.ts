import type { EditorState } from '../model/EditorState';
import type { ViewPreset } from '../scene/CameraRig';
import { el } from '../utils/dom';

interface ToolbarActions {
  setPreset(preset: ViewPreset): void;
  fit(): void;
}

const VIEWS: [ViewPreset, string, string][] = [
  ['iso', '3D', '3D view (Q)'],
  ['front', 'Front', 'Front view (F)'],
  ['side', 'Side', 'Side view (S)'],
  ['top', 'Top', 'Top view (T)'],
];

/** Left toolbar of the editor: flat layout toggle, view presets, recentre. */
export function createEditorToolbar(editor: EditorState, actions: ToolbarActions): HTMLElement {
  const flatButton = el('button', {
    className: 'tool-button flat-button',
    textContent: '▭ Lay flat',
    title: 'Shows every board laid flat with its dimensions (P)',
    onclick: () => editor.toggleFlat(),
  });
  editor.onChange((state) => {
    flatButton.classList.toggle('active', state.flat);
    flatButton.textContent = state.flat ? '◰ Back to furniture' : '▭ Lay flat';
  });
  return el(
    'div',
    { className: 'editor-toolbar' },
    flatButton,
    el(
      'div',
      { className: 'segmented' },
      ...VIEWS.map(([preset, text, title]) =>
        el('button', { textContent: text, title, onclick: () => actions.setPreset(preset) }),
      ),
    ),
    el('button', {
      className: 'tool-button',
      textContent: '⌖ Recenter',
      title: 'Recenter (Home)',
      onclick: actions.fit,
    }),
  );
}

/** Reminder of the mouse controls, bottom left of the editor. */
export function createControlsHint(): HTMLElement {
  return el(
    'div',
    { className: 'controls-hint' },
    'Click: select · drag a large face: move · drag an edge: stretch',
    el('br'),
    'Ctrl: vertical · Shift: one axis · Alt: no magnet · drag empty space: orbit · right drag: pan',
  );
}

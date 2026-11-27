import type { EditorState } from '../model/EditorState';
import type { ViewPreset } from '../scene/CameraRig';
import { el } from '../utils/dom';

interface ToolbarActions {
  setPreset(preset: ViewPreset): void;
  fit(): void;
}

const VIEWS: [ViewPreset, string, string][] = [
  ['iso', '3D', 'Vue 3D (Q)'],
  ['front', 'Face', 'Vue de face (F)'],
  ['side', 'Côté', 'Vue de côté (S)'],
  ['top', 'Dessus', 'Vue de dessus (T)'],
];

/** Left toolbar of the editor: flat layout toggle, view presets, recentre. */
export function createEditorToolbar(editor: EditorState, actions: ToolbarActions): HTMLElement {
  const flatButton = el('button', {
    className: 'tool-button flat-button',
    textContent: '▭ Mise à plat',
    title: 'Montre les planches à plat avec leurs dimensions (P)',
    onclick: () => editor.toggleFlat(),
  });
  editor.onChange((state) => {
    flatButton.classList.toggle('active', state.flat);
    flatButton.textContent = state.flat ? '◰ Retour au meuble' : '▭ Mise à plat';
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
      textContent: '⌖ Recentrer',
      title: 'Recentrer (Home)',
      onclick: actions.fit,
    }),
  );
}

/** Reminder of the mouse controls, bottom left of the editor. */
export function createControlsHint(): HTMLElement {
  return el(
    'div',
    { className: 'controls-hint' },
    'Clic gauche : sélectionner · glisser une grande face : déplacer · glisser un chant : étirer',
    el('br'),
    'Ctrl : vertical · Shift : un seul axe · Alt : sans aimant · glisser le vide : orbite · clic droit : panoramique',
  );
}

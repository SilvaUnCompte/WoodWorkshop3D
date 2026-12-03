import { t } from '../i18n';
import type { EditorState } from '../model/EditorState';
import type { ViewPreset } from '../scene/CameraRig';
import { el } from '../utils/dom';
import { openHelp } from './HelpDialog';

interface ToolbarActions {
  setPreset(preset: ViewPreset): void;
  fit(): void;
}

const VIEWS: ViewPreset[] = ['iso', 'front', 'side', 'top'];

/** Left toolbar of the editor: flat layout toggle, view presets, recentre. */
export function createEditorToolbar(editor: EditorState, actions: ToolbarActions): HTMLElement {
  const flatButton = el('button', {
    className: 'tool-button flat-button',
    textContent: t('editor.layFlat'),
    title: t('editor.layFlatTitle'),
    onclick: () => editor.toggleFlat(),
  });
  editor.onChange((state) => {
    flatButton.classList.toggle('active', state.flat);
    flatButton.textContent = state.flat ? t('editor.backToFurniture') : t('editor.layFlat');
  });
  return el(
    'div',
    { className: 'editor-toolbar' },
    flatButton,
    el(
      'div',
      { className: 'segmented' },
      ...VIEWS.map((preset) =>
        el('button', {
          textContent: t(`editor.views.${preset}`),
          title: t(`editor.viewTitles.${preset}`),
          onclick: () => actions.setPreset(preset),
        }),
      ),
    ),
    el('button', {
      className: 'tool-button',
      textContent: t('editor.recenter'),
      title: t('editor.recenterTitle'),
      onclick: actions.fit,
    }),
    el('button', {
      className: 'tool-button',
      textContent: t('help.button'),
      title: t('help.buttonTitle'),
      onclick: openHelp,
    }),
  );
}

/** Reminder of the mouse controls, bottom left of the editor. */
export function createControlsHint(): HTMLElement {
  return el('div', { className: 'controls-hint' }, t('editor.hint1'), el('br'), t('editor.hint2'));
}

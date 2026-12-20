import { t } from '../i18n';
import { TABS } from '../model/EditorState';
import { el } from '../utils/dom';
import { openOverlay } from './overlay';

/** Keys, and what they do (`help.rows.<id>`). Rows without keys are mouse gestures (`help.gestures.<id>`). */
const SECTIONS: { title: 'keyboard' | 'mouse' | 'cutout'; rows: [id: string, keys?: string][] }[] = [
  {
    title: 'keyboard',
    rows: [
      ['tabs', `1 – ${TABS.length}`],
      ['undoRedo', 'Ctrl+Z · Ctrl+Y'],
      ['views', 'Q · F · S · T'],
      ['recenter', 'Home'],
      ['layFlat', 'P'],
      ['rotate', 'R · Shift+R'],
      ['duplicate', 'Ctrl+D'],
      ['copyPaste', 'Ctrl+C · Ctrl+V'],
      ['selectAll', 'Ctrl+A'],
      ['arrows', '← → ↑ ↓'],
      ['spacing', 'Shift'],
      ['group', 'Ctrl+G · Ctrl+Shift+G'],
      ['delete', 'Del'],
      ['deselect', 'Esc'],
      ['help', '?'],
    ],
  },
  {
    title: 'mouse',
    rows: [['select'], ['move'], ['stretch'], ['modifiers', 'Ctrl · Shift · Alt'], ['orbit'], ['pan']],
  },
  {
    title: 'cutout',
    rows: [
      ['tools', '1 – 6'],
      ['snap', 'Alt'],
      ['closeShape', 'Enter'],
      ['removePoint', 'Backspace'],
      ['dropShape', 'Esc'],
    ],
  },
];

/** List of the keyboard shortcuts and mouse controls. */
export function openHelp(): void {
  const texts = t('help.rows', { returnObjects: true }) as Record<string, string>;
  const gestures = t('help.gestures', { returnObjects: true }) as Record<string, string>;
  const dialog = el(
    'div',
    { className: 'dialog help-dialog' },
    el(
      'header',
      {},
      el('h1', { textContent: t('help.title') }),
      el('button', { className: 'tool-button', textContent: t('manual.close'), onclick: () => close() }),
    ),
    el(
      'div',
      { className: 'help-body' },
      ...SECTIONS.map(({ title, rows }) =>
        el(
          'section',
          {},
          el('h3', { textContent: t(`help.sections.${title}`) }),
          el(
            'dl',
            {},
            ...rows.flatMap(([id, keys]) => [
              el('dt', { textContent: keys ?? gestures[id] }),
              el('dd', { textContent: texts[id] }),
            ]),
          ),
        ),
      ),
    ),
  );
  const close = openOverlay(dialog, (event) => {
    if (event.key === 'Escape' || event.key === '?') close();
  });
}

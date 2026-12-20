import { TABS, type EditorState } from '../model/EditorState';
import { LANGUAGES, language, t, type Language } from '../i18n';
import { el } from '../utils/dom';

/** Top bar switching between the four steps of the workflow (keys 1 to 4). */
export function createTabBar(editor: EditorState, onLanguage: (language: Language) => void): HTMLElement {
  const buttons = TABS.map((tab, index) =>
    el(
      'button',
      { className: 'tab', onclick: () => editor.set({ tab }), title: t('tabs.key', { n: index + 1 }) },
      el('span', { className: 'tab-index', textContent: `0${index + 1}` }),
      t(`tabs.${tab}`),
    ),
  );
  const render = () => {
    buttons.forEach((b, i) => b.classList.toggle('active', TABS[i] === editor.state.tab));
    // The bar scrolls sideways on narrow screens.
    buttons[TABS.indexOf(editor.state.tab)].scrollIntoView({ block: 'nearest', inline: 'nearest' });
  };
  editor.onChange(render);
  render();
  const languages = el(
    'div',
    { className: 'segmented language-switch', title: t('language.switchTo') },
    ...LANGUAGES.map((code) =>
      el('button', {
        textContent: code.toUpperCase(),
        className: code === language ? 'active' : '',
        onclick: () => code !== language && onLanguage(code),
      }),
    ),
  );
  return el(
    'nav',
    { className: 'tab-bar' },
    el('span', { className: 'brand', textContent: 'WOODWORKSHOP·3D' }),
    ...buttons,
    languages,
  );
}

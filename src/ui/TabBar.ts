import { TABS, type EditorState, type Tab } from '../model/EditorState';
import { el } from '../utils/dom';

export const TAB_LABELS: Record<Tab, string> = {
  preparation: 'Preparation',
  editor: 'Editor',
  joints: 'Joints',
  estimates: 'Estimates',
};

/** Top bar switching between the four steps of the workflow (keys 1 to 4). */
export function createTabBar(editor: EditorState): HTMLElement {
  const buttons = TABS.map((tab, index) =>
    el(
      'button',
      { className: 'tab', onclick: () => editor.set({ tab }), title: `Key ${index + 1}` },
      el('span', { className: 'tab-index', textContent: `0${index + 1}` }),
      TAB_LABELS[tab],
    ),
  );
  const render = () => buttons.forEach((b, i) => b.classList.toggle('active', TABS[i] === editor.state.tab));
  editor.onChange(render);
  render();
  return el(
    'nav',
    { className: 'tab-bar' },
    el('span', { className: 'brand', textContent: 'WOODWORKSHOP·3D' }),
    ...buttons,
  );
}

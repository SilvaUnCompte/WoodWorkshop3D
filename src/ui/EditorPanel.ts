import type { BoardCommands } from '../editing/commands';
import { t } from '../i18n';
import { templateLabel } from '../i18n/labels';
import { AXES, boardThickness, findTemplate, MIN_DIMENSION } from '../model/boards';
import type { EditorState } from '../model/EditorState';
import type { Store } from '../model/Store';
import type { Board } from '../model/types';
import { el } from '../utils/dom';
import { openCutoutDialog } from './CutoutDialog';
import { actionRow, numberField, readonlyField, selectField, textField } from './form';

function boardCard(store: Store, commands: BoardCommands, board: Board): HTMLElement {
  const project = store.state;
  const templates = project.templates.filter((tpl) => tpl.enabled || tpl.id === board.templateId);
  return el(
    'div',
    { className: 'card' },
    textField(t('editor.name'), board.name, (name) => commands.edit((b) => (b.name = name))),
    selectField(
      t('editor.template'),
      board.templateId,
      templates.map((tpl) => [tpl.id, templateLabel(tpl)]),
      (templateId) => commands.edit((b) => (b.templateId = templateId)),
    ),
    el(
      'div',
      { className: 'field-row' },
      numberField(t('editor.length'), board.length, (v) => commands.edit((b) => (b.length = v)), {
        min: MIN_DIMENSION,
      }),
      numberField(t('editor.width'), board.width, (v) => commands.edit((b) => (b.width = v)), {
        min: MIN_DIMENSION,
      }),
    ),
    readonlyField(t('editor.thickness'), `${boardThickness(project, board)} mm`),
    el(
      'div',
      { className: 'field-row' },
      ...AXES.map((axis) =>
        numberField(axis.toUpperCase(), board.origin[axis], (v) =>
          commands.edit((b) => (b.origin[axis] = v)),
        ),
      ),
    ),
    actionRow({
      text: board.cutouts.length
        ? `${t('cutout.open')} · ${t('cutout.count', { count: board.cutouts.length })}`
        : t('cutout.open'),
      onClick: () => openCutoutDialog(board, (cutouts) => commands.edit((b) => (b.cutouts = cutouts))),
    }),
    actionRow(
      { text: t('editor.turn'), onClick: () => commands.rotate('y') },
      { text: t('editor.tipOver'), onClick: () => commands.rotate('x') },
      { text: t('editor.duplicate'), onClick: () => commands.duplicate() },
      { text: t('editor.delete'), onClick: () => commands.remove(), danger: true },
    ),
  );
}

function addMenu(store: Store, editor: EditorState, commands: BoardCommands, close: () => void): HTMLElement {
  const enabled = store.state.templates.filter((tpl) => tpl.enabled);
  if (!enabled.length) {
    return el(
      'div',
      { className: 'add-menu' },
      el('p', { className: 'muted', textContent: t('editor.noTemplate') }),
      el('button', {
        className: 'tool-button',
        textContent: t('editor.goToPreparation'),
        onclick: () => editor.set({ tab: 'preparation' }),
      }),
    );
  }
  return el(
    'div',
    { className: 'add-menu' },
    ...enabled.map((tpl) =>
      el('button', {
        className: 'menu-item',
        textContent: templateLabel(tpl),
        onclick: () => {
          close();
          commands.add(tpl.id);
        },
      }),
    ),
  );
}

/** Right panel of the editor: list of boards, the selected one unfolds its settings. */
export function createEditorPanel(store: Store, editor: EditorState, commands: BoardCommands): HTMLElement {
  const title = el('h2');
  const menuSlot = el('div');
  let menuOpen = false;
  const toggleMenu = (open = !menuOpen) => {
    menuOpen = open;
    menuSlot.replaceChildren(open ? addMenu(store, editor, commands, () => toggleMenu(false)) : '');
  };
  const addButton = el('button', {
    className: 'add-button',
    textContent: '+',
    title: t('editor.addBoard'),
    onclick: () => toggleMenu(),
  });
  const list = el('ul', { className: 'item-list' });

  const render = () => {
    const project = store.state;
    title.textContent = t('editor.boards', { count: project.boards.length });
    list.replaceChildren(
      ...project.boards.map((board) => {
        const selected = board.id === editor.state.selectedId;
        const template = findTemplate(project, board.templateId);
        return el(
          'li',
          { className: selected ? 'selected' : '' },
          el(
            'div',
            { className: 'item-header', onclick: () => editor.select(selected ? undefined : board.id) },
            el('span', { className: 'item-name', textContent: board.name }),
            el('span', {
              className: 'item-detail',
              textContent: `${board.length} × ${board.width} · ${template ? templateLabel(template) : '?'}`,
            }),
          ),
          selected ? boardCard(store, commands, board) : null,
        );
      }),
    );
    if (!project.boards.length) {
      list.append(el('li', { className: 'empty', textContent: t('editor.noBoard') }));
    }
    list.querySelector('li.selected')?.scrollIntoView({ block: 'nearest' });
    if (menuOpen) toggleMenu(true);
  };

  let lastSelected: string | undefined;
  editor.onChange((state) => {
    if (state.selectedId === lastSelected) return;
    lastSelected = state.selectedId;
    render();
  });
  store.onChange(render);
  render();
  return el('aside', { className: 'side-panel' }, el('header', {}, title, addButton), menuSlot, list);
}

import type { BoardCommands } from '../editing/commands';
import { AXES, boardThickness, findTemplate, MIN_DIMENSION, templateLabel } from '../model/boards';
import type { EditorState } from '../model/EditorState';
import type { Store } from '../model/Store';
import type { Board } from '../model/types';
import { el } from '../utils/dom';
import { actionRow, numberField, readonlyField, selectField, textField } from './form';

function boardCard(store: Store, commands: BoardCommands, board: Board): HTMLElement {
  const project = store.state;
  const templates = project.templates.filter((t) => t.enabled || t.id === board.templateId);
  return el(
    'div',
    { className: 'card' },
    textField('Nom', board.name, (name) => commands.edit((b) => (b.name = name))),
    selectField(
      'Planche',
      board.templateId,
      templates.map((t) => [t.id, templateLabel(t)]),
      (templateId) => commands.edit((b) => (b.templateId = templateId)),
    ),
    numberField('Longueur', board.length, (v) => commands.edit((b) => (b.length = v)), {
      min: MIN_DIMENSION,
    }),
    numberField('Largeur', board.width, (v) => commands.edit((b) => (b.width = v)), { min: MIN_DIMENSION }),
    readonlyField('Épaisseur', `${boardThickness(project, board)} mm`),
    el(
      'div',
      { className: 'field-row' },
      ...AXES.map((axis) =>
        numberField(axis.toUpperCase(), board.origin[axis], (v) =>
          commands.edit((b) => (b.origin[axis] = v)),
        ),
      ),
    ),
    actionRow(
      { text: '↻ Pivoter', onClick: () => commands.rotate('y') },
      { text: '⤓ Basculer', onClick: () => commands.rotate('x') },
      { text: 'Dupliquer', onClick: () => commands.duplicate() },
      { text: 'Supprimer', onClick: () => commands.remove(), danger: true },
    ),
  );
}

function addMenu(store: Store, editor: EditorState, commands: BoardCommands, close: () => void): HTMLElement {
  const enabled = store.state.templates.filter((t) => t.enabled);
  if (!enabled.length) {
    return el(
      'div',
      { className: 'add-menu' },
      el('p', { className: 'muted', textContent: 'Aucune planche cochée.' }),
      el('button', {
        className: 'tool-button',
        textContent: 'Aller à Préparation',
        onclick: () => editor.set({ tab: 'preparation' }),
      }),
    );
  }
  return el(
    'div',
    { className: 'add-menu' },
    ...enabled.map((t) =>
      el('button', {
        className: 'menu-item',
        textContent: templateLabel(t),
        onclick: () => {
          close();
          commands.add(t.id);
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
    title: 'Ajouter une planche',
    onclick: () => toggleMenu(),
  });
  const list = el('ul', { className: 'item-list' });

  const render = () => {
    const project = store.state;
    title.textContent = `Planches · ${project.boards.length}`;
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
      list.append(
        el('li', { className: 'empty', textContent: 'Aucune planche. Clique sur + pour commencer.' }),
      );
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

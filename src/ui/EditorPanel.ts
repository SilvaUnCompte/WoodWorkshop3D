import type { BoardCommands } from '../editing/commands';
import { t } from '../i18n';
import { templateLabel } from '../i18n/labels';
import { AXES, boardsBox, boardThickness, findTemplate, MIN_DIMENSION } from '../model/boards';
import type { EditorState } from '../model/EditorState';
import {
  canMoveInto,
  childBoards,
  childGroups,
  findGroup,
  groupChain,
  parentOf,
  selectedBoards,
  treeOrder,
} from '../model/groups';
import type { Store } from '../model/Store';
import type { Axis, Board, BoardGroup, Project } from '../model/types';
import { el } from '../utils/dom';
import { openCutoutDialog } from './CutoutDialog';
import { collapsible, type Fold } from './collapsible';
import { icon } from './icons';
import { actionRow, numberField, readonlyField, selectField, textField } from './form';

/** Step (mm) of the input arrows. */
const EDITOR_STEP = 10;
/** Captioned row of X / Y / Z number fields. */
function axesRow(
  caption: string,
  value: (axis: Axis) => number,
  onCommit: (axis: Axis, v: number) => void,
  min?: number,
) {
  return el(
    'div',
    { className: 'field-group' },
    el('span', { className: 'field-caption', textContent: caption }),
    el(
      'div',
      { className: 'field-row' },
      ...AXES.map((axis) =>
        numberField(axis.toUpperCase(), value(axis), (v) => onCommit(axis, v), { min, step: EDITOR_STEP }),
      ),
    ),
  );
}

/** Fields and actions shared by boards and groups: name, parent group, position, transforms. */
function commonFields(project: Project, commands: BoardCommands, item: Board | BoardGroup) {
  const box = boardsBox(project, selectedBoards(project, item.id));
  const parents = project.groups.filter((g) => canMoveInto(project, item.id, g.id));
  return {
    name: textField(t('editor.name'), item.name, (name) => commands.rename(name)),
    parent: selectField(
      t('editor.group'),
      parentOf(project, item.id) ?? '',
      [['', t('editor.noGroup')], ...parents.map((g): [string, string] => [g.id, g.name])],
      (parentId) => commands.setSelectionParent(parentId || undefined),
    ),
    position:
      box &&
      axesRow(
        t('editor.position'),
        (axis) => box.min[axis],
        (axis, v) => commands.moveTo(axis, v),
      ),
    actions: (...extra: Parameters<typeof actionRow>) =>
      actionRow(
        { text: t('editor.turn'), onClick: () => commands.rotate('y') },
        { text: t('editor.tipOver'), onClick: () => commands.rotate('x') },
        { text: t('editor.duplicate'), onClick: () => commands.duplicate() },
        ...extra,
        { text: t('editor.delete'), onClick: () => commands.remove(), danger: true },
      ),
  };
}

function boardCard(project: Project, commands: BoardCommands, board: Board): HTMLElement {
  const templates = project.templates.filter((tpl) => tpl.enabled || tpl.id === board.templateId);
  const common = commonFields(project, commands, board);
  return el(
    'div',
    { className: 'card' },
    common.name,
    selectField(
      t('editor.template'),
      board.templateId,
      templates.map((tpl) => [tpl.id, templateLabel(tpl)]),
      (templateId) => commands.edit((b) => (b.templateId = templateId)),
    ),
    common.parent,
    el(
      'div',
      { className: 'field-row' },
      numberField(t('editor.length'), board.length, (v) => commands.resizeDimension('length', v), {
        min: MIN_DIMENSION,
        step: EDITOR_STEP,
      }),
      numberField(t('editor.width'), board.width, (v) => commands.resizeDimension('width', v), {
        min: MIN_DIMENSION,
        step: EDITOR_STEP,
      }),
    ),
    readonlyField(t('editor.thickness'), `${boardThickness(project, board)} mm`),
    common.position,
    actionRow({
      text: board.cutouts.length
        ? `${t('cutout.open')} · ${t('cutout.count', { count: board.cutouts.length })}`
        : t('cutout.open'),
      onClick: () => openCutoutDialog(board, (cutouts) => commands.edit((b) => (b.cutouts = cutouts))),
    }),
    common.actions(),
  );
}

function groupCard(project: Project, commands: BoardCommands, group: BoardGroup): HTMLElement {
  const box = boardsBox(project, selectedBoards(project, group.id));
  const common = commonFields(project, commands, group);
  return el(
    'div',
    { className: 'card' },
    common.name,
    common.parent,
    box &&
      axesRow(
        t('editor.size'),
        (axis) => box.max[axis] - box.min[axis],
        (axis, v) => commands.resize(axis, v),
        MIN_DIMENSION,
      ),
    common.position,
    common.actions({ text: t('editor.ungroup'), onClick: () => commands.ungroup() }),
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

/** Small borderless button in a tree row; does not select the row. */
const rowButton = (content: string | Node, title: string, onClick: () => void, className = '') =>
  el(
    'button',
    {
      className: `row-button ${className}`,
      title,
      onclick: (event: MouseEvent) => {
        event.stopPropagation();
        onClick();
      },
    },
    content,
  );

/** Text cut with an ellipsis when too long, shown in full on hover. */
const ellipsis = (className: string, text: string) =>
  el('span', { className, textContent: text, title: text });

/**
 * Right panel of the editor: tree of groups and boards, the selected one unfolds its settings.
 * Rows can be dragged onto a group to move them into it, or onto the empty space to move them to the root.
 */
export function createEditorPanel(store: Store, editor: EditorState, commands: BoardCommands): HTMLElement {
  const title = el('h2');
  // Floats over the list, below the header buttons.
  const menuSlot = el('div', { className: 'add-menu-slot' });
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
  const groupButton = el(
    'button',
    { className: 'add-button', title: t('editor.newGroupTitle'), onclick: () => commands.group() },
    icon('group'),
  );
  const list = el('ul', { className: 'item-list' });
  const collapsed = new Set<string>();
  // Cards and group contents to animate in the next render only.
  const cardFolds = new Map<string, Fold>();
  const treeFolds = new Map<string, Fold>();
  const animate = (folds: Map<string, Fold>, changes: [string, Fold][]) => {
    for (const [id, fold] of changes) folds.set(id, fold);
    render();
    folds.clear();
  };
  let dragged: string | undefined;

  /** Lets a row receive dragged rows, moving them into `parentId`. */
  const dropTarget = (target: HTMLElement, parentId: string | undefined) => {
    const accepts = () => dragged !== undefined && canMoveInto(store.state, dragged, parentId);
    target.addEventListener('dragover', (event) => {
      if (!accepts()) return;
      event.preventDefault();
      event.stopPropagation();
      target.classList.add('drop-target');
    });
    target.addEventListener('dragleave', (event) => {
      // Moving over a child row also fires dragleave on its container.
      if (!target.contains(event.relatedTarget as Node | null)) target.classList.remove('drop-target');
    });
    target.addEventListener('drop', (event) => {
      target.classList.remove('drop-target');
      if (!accepts()) return;
      event.preventDefault();
      event.stopPropagation();
      // Dragging a selected row moves the whole selection.
      const ids = editor.selectedIds.includes(dragged!) ? editor.selectedIds : [dragged!];
      commands.setParent(ids, parentId);
    });
  };
  dropTarget(list, undefined);

  /** Tree row: `lead` (group caret or spacer), name, `detail`, visibility toggle, then the body. */
  const row = (
    project: Project,
    item: Board | BoardGroup,
    lead: HTMLElement,
    detail: string,
    body: (HTMLElement | null)[],
  ) => {
    const selected = editor.selectedIds.includes(item.id);
    const main = item.id === editor.state.selectedId;
    const fold = cardFolds.get(item.id) ?? 'open';
    // Only the main selection shows its card. A card just closed is still drawn while it folds.
    const showCard = main || fold === 'closing';
    const headerElement = el(
      'div',
      {
        className: 'item-header',
        draggable: true,
        onclick: (event: MouseEvent) => {
          if (main && editor.selectedIds.length === 1 && !event.ctrlKey && !event.shiftKey)
            editor.select(undefined);
          else editor.clickSelect(item.id, event, () => treeOrder(store.state));
        },
        ondragstart: (event: DragEvent) => {
          dragged = item.id;
          event.dataTransfer!.effectAllowed = 'move';
        },
        ondragend: () => (dragged = undefined),
      },
      lead,
      ellipsis('item-name', item.name),
      ellipsis('item-detail', detail),
      rowButton(
        icon(item.hidden ? 'eyeOff' : 'eye'),
        t('editor.toggleVisibility'),
        () => commands.toggleHidden(item.id),
        'visibility-button',
      ),
    );
    return el(
      'li',
      { className: `${selected ? 'selected' : ''} ${item.hidden ? 'hidden-item' : ''}` },
      headerElement,
      showCard
        ? collapsible(
            'templateId' in item ? boardCard(project, commands, item) : groupCard(project, commands, item),
            fold,
          )
        : null,
      ...body,
    );
  };

  const boardRow = (project: Project, board: Board) => {
    const template = findTemplate(project, board.templateId);
    return row(
      project,
      board,
      el('span', { className: 'row-spacer' }),
      template ? templateLabel(template) : '?',
      [],
    );
  };

  const groupRow = (project: Project, group: BoardGroup): HTMLElement => {
    const open = !collapsed.has(group.id);
    const fold = treeFolds.get(group.id) ?? 'open';
    const children = level(project, group.id);
    const item = row(
      project,
      group,
      rowButton(open ? '▾' : '▸', t('editor.toggleOpen'), () => {
        if (open) collapsed.add(group.id);
        else collapsed.delete(group.id);
        animate(treeFolds, [[group.id, open ? 'closing' : 'opening']]);
      }),
      t('units.boards', { count: selectedBoards(project, group.id).length }),
      [
        (open || fold === 'closing') && children.length
          ? collapsible(el('ul', { className: 'tree-children' }, ...children), fold)
          : null,
      ],
    );
    item.classList.add('group-row');
    // The whole group box takes drops; a nested group, being inside, takes them first.
    dropTarget(item, group.id);
    return item;
  };

  /** Rows of the groups, then the boards, directly in `parentId`. */
  const level = (project: Project, parentId?: string): HTMLElement[] => [
    ...childGroups(project, parentId).map((g) => groupRow(project, g)),
    ...childBoards(project, parentId).map((b) => boardRow(project, b)),
  ];

  const render = () => {
    const project = store.state;
    const { selectedId } = editor.state;
    // Unfold the groups around the selection, so that it shows.
    const parent = selectedId && parentOf(project, selectedId);
    for (const group of groupChain(project, parent)) collapsed.delete(group.id);
    for (const id of collapsed) if (!findGroup(project, id)) collapsed.delete(id);
    title.textContent = t('editor.boards', { count: project.boards.length });
    list.replaceChildren(...level(project));
    if (!project.boards.length && !project.groups.length) {
      list.append(el('li', { className: 'empty', textContent: t('editor.noBoard') }));
    }
    list.querySelector('li.selected')?.scrollIntoView({ block: 'nearest' });
    if (menuOpen) toggleMenu(true);
  };

  let lastSelected: string | undefined;
  let lastExtra = editor.state.extraSelected;
  editor.onChange((state) => {
    if (state.selectedId === lastSelected) {
      if (state.extraSelected !== lastExtra) render();
      lastExtra = state.extraSelected;
      return;
    }
    lastExtra = state.extraSelected;
    const folds: [string, Fold][] = [];
    if (lastSelected) folds.push([lastSelected, 'closing']);
    if (state.selectedId) folds.push([state.selectedId, lastSelected ? 'openingAfterClose' : 'opening']);
    lastSelected = state.selectedId;
    animate(cardFolds, folds);
  });
  store.onChange(render);
  render();
  const header = el(
    'header',
    {},
    title,
    el('div', { className: 'header-buttons' }, groupButton, addButton),
    menuSlot,
  );
  document.addEventListener('pointerdown', (event) => {
    if (menuOpen && !header.contains(event.target as Node)) toggleMenu(false);
  });
  return el('aside', { className: 'side-panel' }, header, list);
}

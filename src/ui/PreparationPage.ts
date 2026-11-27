import { boardsUsing } from '../model/boards';
import type { Store } from '../model/Store';
import type { BoardTemplate } from '../model/types';
import { el } from '../utils/dom';
import { toast } from './toast';

const MATERIALS_LIST_ID = 'materials';

function usageBadge(store: Store, template: BoardTemplate): HTMLElement | null {
  const count = boardsUsing(store.state, template.id);
  if (!count) return null;
  const warn = !template.enabled;
  return el('span', {
    className: warn ? 'badge warn' : 'badge',
    textContent: `${count} planche${count > 1 ? 's' : ''}`,
    title: warn ? 'Décochée mais utilisée dans le meuble' : 'Planches du meuble utilisant ce modèle',
  });
}

function enabledToggle(store: Store, template: BoardTemplate): HTMLInputElement {
  const input = el('input', { type: 'checkbox', checked: template.enabled });
  input.addEventListener('change', () =>
    store.update((project) => {
      const target = project.templates.find((t) => t.id === template.id);
      if (target) target.enabled = input.checked;
    }),
  );
  return input;
}

function standardGroups(store: Store): HTMLElement[] {
  const groups = new Map<string, BoardTemplate[]>();
  for (const template of store.state.templates.filter((t) => t.builtin)) {
    groups.set(template.material, [...(groups.get(template.material) ?? []), template]);
  }
  return [...groups].map(([material, templates]) =>
    el(
      'div',
      { className: 'material-group' },
      el('h3', { textContent: material }),
      ...templates.map((template) =>
        el(
          'label',
          { className: `template-row ${template.enabled ? 'enabled' : ''}` },
          enabledToggle(store, template),
          el('span', { className: 'thickness', textContent: `${template.thickness} mm` }),
          usageBadge(store, template),
        ),
      ),
    ),
  );
}

/** Inline input that commits on change; empty or invalid values are reverted. */
function inlineInput(
  value: string | number,
  onCommit: (value: string) => void,
  props: Partial<Pick<HTMLInputElement, 'type' | 'min' | 'step' | 'className' | 'placeholder'>> = {},
): HTMLInputElement {
  const input = el('input', { value: String(value), ...props });
  input.addEventListener('change', () => {
    const trimmed = input.value.trim();
    if (trimmed && input.checkValidity()) onCommit(trimmed);
    else input.value = String(value);
  });
  return input;
}

function customRow(store: Store, template: BoardTemplate): HTMLElement {
  const edit = (recipe: (t: BoardTemplate) => void) =>
    store.update((project) => {
      const target = project.templates.find((t) => t.id === template.id);
      if (target) recipe(target);
    });
  const remove = () => {
    const count = boardsUsing(store.state, template.id);
    if (count) {
      toast(`Utilisée par ${count} planche${count > 1 ? 's' : ''} : supprime-les d'abord`, 'error');
      return;
    }
    store.update((project) => {
      project.templates = project.templates.filter((t) => t.id !== template.id);
    });
  };
  return el(
    'div',
    { className: `template-row custom ${template.enabled ? 'enabled' : ''}` },
    enabledToggle(store, template),
    inlineInput(template.name, (name) => edit((t) => (t.name = name)), { className: 'name' }),
    inlineInput(template.material, (material) => edit((t) => (t.material = material)), {
      className: 'material',
      placeholder: 'Matériau',
    }),
    inlineInput(template.thickness, (value) => edit((t) => (t.thickness = Number(value))), {
      type: 'number',
      min: '1',
      step: '0.5',
      className: 'thickness-input',
    }),
    el('span', { className: 'unit', textContent: 'mm' }),
    usageBadge(store, template),
    el('button', { className: 'icon-button danger', textContent: '×', title: 'Supprimer', onclick: remove }),
  );
}

function addForm(store: Store): HTMLElement {
  const name = el('input', { placeholder: 'Nom (ex. Tasseau pin)', required: true });
  const material = el('input', { placeholder: 'Matériau' });
  material.setAttribute('list', MATERIALS_LIST_ID);
  const thickness = el('input', {
    type: 'number',
    min: '1',
    step: '0.5',
    placeholder: 'Ép.',
    required: true,
  });
  const form = el(
    'form',
    { className: 'template-row add-form' },
    name,
    material,
    thickness,
    el('span', { className: 'unit', textContent: 'mm' }),
    el('button', { className: 'tool-button primary', type: 'submit', textContent: 'Ajouter' }),
  );
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const template: BoardTemplate = {
      id: crypto.randomUUID(),
      name: name.value.trim(),
      material: material.value.trim() || name.value.trim(),
      thickness: Number(thickness.value),
      enabled: true,
      builtin: false,
    };
    store.update((project) => project.templates.push(template));
  });
  return form;
}

/** Preparation tab: the board templates the furniture can be built from. */
export function createPreparationPage(store: Store): HTMLElement {
  const standard = el('div', { className: 'material-grid' });
  const custom = el('div', { className: 'custom-list' });
  const materials = el('datalist', { id: MATERIALS_LIST_ID });
  const render = () => {
    standard.replaceChildren(...standardGroups(store));
    const customs = store.state.templates.filter((t) => !t.builtin);
    custom.replaceChildren(
      ...customs.map((t) => customRow(store, t)),
      customs.length ? '' : el('p', { className: 'muted', textContent: 'Aucune planche personnalisée.' }),
      addForm(store),
    );
    const names = new Set(store.state.templates.map((t) => t.material));
    materials.replaceChildren(...[...names].map((value) => el('option', { value })));
  };
  store.onChange(render);
  render();
  return el(
    'section',
    { className: 'page preparation' },
    el('h1', { textContent: 'Planches disponibles' }),
    el('p', {
      className: 'muted',
      textContent:
        "Coche les planches utilisables : elles seront proposées à la création d'une planche dans l'éditeur. " +
        'Longueur et largeur se règlent ensuite sur chaque planche.',
    }),
    el('h2', { textContent: 'Standards' }),
    standard,
    el('h2', { textContent: 'Personnalisées' }),
    custom,
    materials,
  );
}

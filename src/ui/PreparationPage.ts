import { t } from '../i18n';
import { boardsCount, materialName } from '../i18n/labels';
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
    textContent: boardsCount(count),
    title: warn ? t('preparation.uncheckedButUsed') : t('preparation.usedTitle'),
  });
}

function enabledToggle(store: Store, template: BoardTemplate): HTMLInputElement {
  const input = el('input', { type: 'checkbox', checked: template.enabled });
  input.addEventListener('change', () =>
    store.update((project) => {
      const target = project.templates.find((tpl) => tpl.id === template.id);
      if (target) target.enabled = input.checked;
    }),
  );
  return input;
}

/** Price per m²: empty clears it. */
function priceInput(store: Store, template: BoardTemplate): HTMLInputElement {
  const input = el('input', {
    type: 'number',
    min: '0',
    step: '0.01',
    value: template.price === undefined ? '' : String(template.price),
    className: 'price-input',
    placeholder: t('preparation.pricePlaceholder'),
    title: t('preparation.priceTitle'),
  });
  input.addEventListener('change', () => {
    if (!input.checkValidity()) {
      input.value = template.price === undefined ? '' : String(template.price);
      return;
    }
    store.update((project) => {
      const target = project.templates.find((tpl) => tpl.id === template.id);
      if (target) target.price = input.value === '' ? undefined : Number(input.value);
    });
  });
  return input;
}

function standardGroups(store: Store): HTMLElement[] {
  const groups = new Map<string, BoardTemplate[]>();
  for (const template of store.state.templates.filter((tpl) => tpl.builtin)) {
    const material = materialName(template);
    groups.set(material, [...(groups.get(material) ?? []), template]);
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
          priceInput(store, template),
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
      const target = project.templates.find((tpl) => tpl.id === template.id);
      if (target) recipe(target);
    });
  const remove = () => {
    const count = boardsUsing(store.state, template.id);
    if (count) {
      toast(t('preparation.usedCannotDelete', { boards: boardsCount(count) }), 'error');
      return;
    }
    store.update((project) => {
      project.templates = project.templates.filter((tpl) => tpl.id !== template.id);
    });
  };
  return el(
    'div',
    { className: `template-row custom ${template.enabled ? 'enabled' : ''}` },
    enabledToggle(store, template),
    inlineInput(template.name, (name) => edit((tpl) => (tpl.name = name)), { className: 'name' }),
    inlineInput(template.material, (material) => edit((tpl) => (tpl.material = material)), {
      className: 'material',
      placeholder: t('preparation.materialPlaceholder'),
    }),
    inlineInput(template.thickness, (value) => edit((tpl) => (tpl.thickness = Number(value))), {
      type: 'number',
      min: '1',
      step: '0.5',
      className: 'thickness-input',
    }),
    el('span', { className: 'unit', textContent: 'mm' }),
    usageBadge(store, template),
    priceInput(store, template),
    el('button', {
      className: 'icon-button danger',
      textContent: '×',
      title: t('preparation.delete'),
      onclick: remove,
    }),
  );
}

function addForm(store: Store): HTMLElement {
  const name = el('input', { placeholder: t('preparation.namePlaceholder'), required: true });
  const material = el('input', { placeholder: t('preparation.materialPlaceholder') });
  material.setAttribute('list', MATERIALS_LIST_ID);
  const thickness = el('input', {
    type: 'number',
    min: '1',
    step: '0.5',
    placeholder: t('preparation.thicknessPlaceholder'),
    required: true,
  });
  const form = el(
    'form',
    { className: 'template-row add-form' },
    name,
    material,
    thickness,
    el('span', { className: 'unit', textContent: 'mm' }),
    el('button', { className: 'tool-button primary', type: 'submit', textContent: t('preparation.add') }),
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
    const customs = store.state.templates.filter((tpl) => !tpl.builtin);
    custom.replaceChildren(
      ...customs.map((tpl) => customRow(store, tpl)),
      customs.length ? '' : el('p', { className: 'muted', textContent: t('preparation.noCustom') }),
      addForm(store),
    );
    const names = new Set(store.state.templates.map(materialName));
    materials.replaceChildren(...[...names].map((value) => el('option', { value })));
  };
  store.onChange(render);
  render();
  return el(
    'section',
    { className: 'page preparation' },
    el('h1', { textContent: t('preparation.title') }),
    el('p', {
      className: 'muted',
      textContent: t('preparation.intro'),
    }),
    el('h2', { textContent: t('preparation.standard') }),
    standard,
    el('h2', { textContent: t('preparation.custom') }),
    custom,
    materials,
  );
}

import { t } from '../i18n';
import { fastenerLabel, kindLabel } from '../i18n/labels';
import type { EditorState } from '../model/EditorState';
import { detectJoints, updateJointSetting, type Joint } from '../model/joints';
import type { Store } from '../model/Store';
import { FIXED_KINDS, REMOVABLE_KINDS, type FastenerKind } from '../model/types';
import { el } from '../utils/dom';

function kindSelect(joint: Joint, onChange: (kind: FastenerKind) => void): HTMLSelectElement {
  const group = (label: string, kinds: readonly FastenerKind[]) =>
    el(
      'optgroup',
      { label },
      ...kinds.map((k) => el('option', { value: k, textContent: kindLabel(k), selected: k === joint.kind })),
    );
  const select = el(
    'select',
    {},
    group(t('joints.groups.fixed'), FIXED_KINDS),
    group(t('joints.groups.removable'), REMOVABLE_KINDS),
  );
  select.addEventListener('change', () => onChange(select.value as FastenerKind));
  return select;
}

function details(joint: Joint): string {
  if (joint.slide) {
    const { slider, grooved, depth, width } = joint.slide;
    return t('joints.slideNote', { board: slider.name, depth, width, other: grooved.name });
  }
  return joint.fastener ? fastenerLabel(joint.fastener) : '—';
}

function jointRow(store: Store, editor: EditorState, joint: Joint): HTMLElement {
  const update = (patch: Parameters<typeof updateJointSetting>[2]) =>
    store.update((project) => updateJointSetting(project, joint.key, patch));
  const count = el('input', {
    type: 'number',
    min: '0',
    step: '1',
    value: String(joint.count),
    disabled: !joint.fastener,
    title: t('joints.automatic', { count: joint.automaticCount }),
  });
  count.addEventListener('change', () => {
    const value = Number(count.value);
    if (count.value === '' || !Number.isInteger(value) || value < 0) count.value = String(joint.count);
    else update({ count: value === joint.automaticCount ? undefined : value });
  });
  const overridden = !!joint.fastener && joint.count !== joint.automaticCount;
  const { contact } = joint;
  const sides = (['x', 'y', 'z'] as const)
    .filter((a) => a !== contact.axis)
    .map((a) => Math.round(contact.max[a] - contact.min[a]));
  const selected = editor.state.selectedJoint === joint.key;
  const row = el(
    'tr',
    {
      className: selected ? 'selected' : '',
      onmouseenter: () => editor.set({ hoveredJoint: joint.key }),
      onmouseleave: () => editor.set({ hoveredJoint: undefined }),
      onclick: (event: MouseEvent) => {
        const target = event.target;
        const control =
          target instanceof HTMLSelectElement ||
          target instanceof HTMLInputElement ||
          target instanceof HTMLButtonElement;
        if (!control) {
          editor.set({ selectedJoint: selected ? undefined : joint.key });
        }
      },
    },
    el(
      'td',
      { className: 'joint-title' },
      el('span', { textContent: joint.through.name }),
      el('span', { className: 'arrow', textContent: ' → ' }),
      el('span', { textContent: joint.into.name }),
      joint.reversible
        ? el('button', {
            className: 'icon-button',
            textContent: '⇄',
            title: t('joints.reverse'),
            onclick: () =>
              update({
                reversed: !store.state.joints.find((s) => s.key === joint.key)?.reversed || undefined,
              }),
          })
        : null,
    ),
    el('td', { className: 'mono muted', textContent: `${sides.join(' × ')} mm` }),
    el(
      'td',
      {},
      kindSelect(joint, (kind) => update({ kind, count: undefined })),
    ),
    el(
      'td',
      { className: 'joint-count' },
      count,
      overridden
        ? el('button', {
            className: 'icon-button',
            textContent: '↺',
            title: t('joints.reset', { count: joint.automaticCount }),
            onclick: () => update({ count: undefined }),
          })
        : null,
    ),
    el('td', { className: 'joint-fastener', textContent: details(joint) }),
  );
  return row;
}

/** Right part of the Joints tab: every contact between boards and how it is fastened. */
export function createJointsPanel(store: Store, editor: EditorState): HTMLElement {
  const title = el('h2');
  const body = el('tbody');
  const columns = ['joint', 'contact', 'kind', 'count', 'fastener'] as const;
  const table = el(
    'table',
    { className: 'joints-table' },
    el('thead', {}, el('tr', {}, ...columns.map((c) => el('th', { textContent: t(`joints.columns.${c}`) })))),
    body,
  );
  const empty = el('p', { className: 'muted empty', textContent: t('joints.none') });
  const render = () => {
    const joints = detectJoints(store.state);
    title.textContent = t('joints.title', { count: joints.length });
    body.replaceChildren(...joints.map((joint) => jointRow(store, editor, joint)));
    body.querySelector('tr.selected')?.scrollIntoView({ block: 'nearest' });
    table.hidden = !joints.length;
    empty.hidden = !!joints.length;
  };
  store.onChange(render);
  let lastSelected: string | undefined;
  editor.onChange((state) => {
    if (state.selectedJoint === lastSelected) return;
    lastSelected = state.selectedJoint;
    render();
  });
  render();
  return el(
    'section',
    { className: 'joints-panel' },
    el('header', {}, title),
    el('p', { className: 'panel-hint', textContent: t('joints.hint') }),
    table,
    empty,
  );
}

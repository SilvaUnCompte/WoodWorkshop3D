import type { EditorState } from '../model/EditorState';
import { detectJoints, FASTENER_LABELS, updateJointSetting, type Joint } from '../model/joints';
import type { Store } from '../model/Store';
import type { FastenerKind } from '../model/types';
import { el } from '../utils/dom';

const KINDS = Object.keys(FASTENER_LABELS) as FastenerKind[];

function jointRow(store: Store, editor: EditorState, joint: Joint): HTMLElement {
  const update = (patch: Parameters<typeof updateJointSetting>[2]) =>
    store.update((project) => updateJointSetting(project, joint.key, patch));
  const kind = el(
    'select',
    {},
    ...KINDS.map((k) =>
      el('option', { value: k, textContent: FASTENER_LABELS[k], selected: k === joint.kind }),
    ),
  );
  kind.addEventListener('change', () => update({ kind: kind.value as FastenerKind, count: undefined }));
  const count = el('input', {
    type: 'number',
    min: '0',
    step: '1',
    value: String(joint.count),
    disabled: joint.kind === 'glue',
    title: `Automatic: ${joint.automaticCount}`,
  });
  count.addEventListener('change', () => {
    const value = Number(count.value);
    if (count.value === '' || !Number.isInteger(value) || value < 0) count.value = String(joint.count);
    else update({ count: value === joint.automaticCount ? undefined : value });
  });
  const overridden = joint.kind !== 'glue' && joint.count !== joint.automaticCount;
  const { contact } = joint;
  const sides = (['x', 'y', 'z'] as const)
    .filter((a) => a !== contact.axis)
    .map((a) => contact.max[a] - contact.min[a]);
  return el(
    'li',
    {
      className: 'joint-row',
      onmouseenter: () => editor.set({ highlightedJoint: joint.key }),
      onmouseleave: () => editor.set({ highlightedJoint: undefined }),
    },
    el(
      'div',
      { className: 'joint-title' },
      el('span', { textContent: joint.through.name }),
      el('span', { className: 'arrow', textContent: '→' }),
      el('span', { textContent: joint.into.name }),
      el('span', { className: 'item-detail', textContent: `${sides.map(Math.round).join(' × ')} mm` }),
    ),
    el(
      'div',
      { className: 'joint-controls' },
      kind,
      count,
      el('span', { className: 'joint-fastener', textContent: joint.fastener?.reference ?? '—' }),
      overridden
        ? el('button', {
            className: 'icon-button',
            textContent: '↺',
            title: `Back to the automatic count (${joint.automaticCount})`,
            onclick: () => update({ count: undefined }),
          })
        : null,
    ),
  );
}

/** Right panel of the Joints tab: every contact between boards and how it is fastened. */
export function createJointsPanel(store: Store, editor: EditorState): HTMLElement {
  const title = el('h2');
  const list = el('ul', { className: 'item-list' });
  const render = () => {
    const joints = detectJoints(store.state);
    title.textContent = `Joints · ${joints.length}`;
    list.replaceChildren(...joints.map((joint) => jointRow(store, editor, joint)));
    if (!joints.length) {
      list.append(el('li', { className: 'empty', textContent: 'No boards touching each other yet.' }));
    }
  };
  store.onChange(render);
  render();
  return el(
    'aside',
    { className: 'side-panel joints-panel' },
    el('header', {}, title),
    el('p', {
      className: 'panel-hint',
      textContent:
        'Detected from boards in contact. Fasteners go through the first board into the second. ' +
        'One fastener every 15 cm, at least 2.',
    }),
    list,
  );
}

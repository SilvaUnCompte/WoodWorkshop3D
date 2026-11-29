import type { EditorState } from '../model/EditorState';
import { detectJoints } from '../model/joints';
import type { Store } from '../model/Store';
import { validate } from '../model/validation';
import { el } from '../utils/dom';

/** Bottom-left list of the problems of the furniture, refreshed on every change. Click selects the board. */
export function createIssueConsole(store: Store, editor: EditorState): HTMLElement {
  const root = el('div', { className: 'issue-console' });
  const render = () => {
    const project = store.state;
    const issues = validate(project, detectJoints(project));
    root.hidden = !issues.length;
    root.replaceChildren(
      ...issues.map((issue) =>
        el(
          'button',
          { className: `issue ${issue.level}`, onclick: () => editor.select(issue.boardIds[0]) },
          el('span', { className: 'issue-icon', textContent: issue.level === 'error' ? '✕' : '!' }),
          issue.message,
        ),
      ),
    );
  };
  store.onChange(render);
  render();
  return root;
}

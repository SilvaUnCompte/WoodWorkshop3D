import type { EditorState } from '../model/EditorState';
import { detectJoints } from '../model/joints';
import type { Store } from '../model/Store';
import { validate, type Issue } from '../model/validation';

function message(project: Project, issue: Issue): string {
  const [a, b] = issue.boardIds.map((id) => findBoard(project, id)!);
  const template = findTemplate(project, a.templateId)!;
  return t(`issues.${issue.code}`, {
    a: a.name,
    b: b?.name,
    name: a.name,
    template: templateLabel(template),
  });
}
import { t } from '../i18n';
import { templateLabel } from '../i18n/labels';
import { findBoard, findTemplate } from '../model/boards';
import type { Project } from '../model/types';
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
          message(project, issue),
        ),
      ),
    );
  };
  store.onChange(render);
  render();
  return root;
}

import { el } from '../utils/dom';

interface IoActions {
  importJson(): void;
  exportJson(): void;
  exportReport(): void;
}

/** Bottom-right import / export buttons. */
export function createIoBar(actions: IoActions): HTMLElement {
  const button = (text: string, onclick: () => void, title: string) =>
    el('button', { className: 'tool-button', textContent: text, onclick, title });
  return el(
    'div',
    { className: 'io-bar' },
    button('Import JSON', actions.importJson, 'Replaces the current project (Ctrl+Z to undo)'),
    button('Export JSON', actions.exportJson, 'Downloads the project as JSON'),
    button('Export report', actions.exportReport, 'Downloads the Estimates tab as a PDF'),
  );
}

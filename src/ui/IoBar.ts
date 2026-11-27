import { el } from '../utils/dom';

interface IoActions {
  importJson(): void;
  exportJson(): void;
}

/** Bottom-right import / export buttons. */
export function createIoBar(actions: IoActions): HTMLElement {
  const button = (text: string, onclick: () => void, title: string) =>
    el('button', { className: 'tool-button', textContent: text, onclick, title });
  const report = el('button', {
    className: 'tool-button',
    textContent: 'Export bilan',
    title: "Bilan de l'onglet Estimations (à venir)",
    disabled: true,
  });
  return el(
    'div',
    { className: 'io-bar' },
    button('Import JSON', actions.importJson, 'Remplace le projet courant (Ctrl+Z pour annuler)'),
    button('Export JSON', actions.exportJson, 'Télécharge le projet en JSON'),
    report,
  );
}

import { t } from '../i18n';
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
    button(t('io.importJson'), actions.importJson, t('io.importTitle')),
    button(t('io.exportJson'), actions.exportJson, t('io.exportTitle')),
    button(t('io.exportReport'), actions.exportReport, t('io.exportReportTitle')),
  );
}

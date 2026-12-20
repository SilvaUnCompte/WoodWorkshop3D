import { t } from '../i18n';
import { el } from '../utils/dom';
import { icon } from './icons';
import { popupMenu } from './popupMenu';

interface IoActions {
  importJson(): void;
  exportJson(): void;
  exportReport(): void;
  exportModel(): void;
}

/** Bottom-right import button, and the export button opening the menu of the formats. */
export function createIoBar(actions: IoActions): HTMLElement {
  const exports: [label: string, title: string, action: () => void][] = [
    [t('io.exportJson'), t('io.exportTitle'), actions.exportJson],
    [t('io.exportReport'), t('io.exportReportTitle'), actions.exportReport],
    [t('io.exportModel'), t('io.exportModelTitle'), actions.exportModel],
  ];
  const slot = el('div', { className: 'export-menu-slot' });
  const exportButton = el(
    'button',
    { className: 'tool-button export-button', onclick: () => menu.toggle() },
    t('io.export'),
    icon('chevronUp', 12),
  );
  const menu = popupMenu(exportButton, slot, (close) =>
    el(
      'div',
      { className: 'add-menu' },
      ...exports.map(([textContent, title, action]) =>
        el('button', {
          className: 'menu-item',
          textContent,
          title,
          onclick: () => {
            close();
            action();
          },
        }),
      ),
    ),
  );
  return el(
    'div',
    { className: 'io-bar' },
    el('button', {
      className: 'tool-button',
      textContent: t('io.importJson'),
      title: t('io.importTitle'),
      onclick: actions.importJson,
    }),
    el('div', { className: 'export-wrapper' }, exportButton, slot),
  );
}

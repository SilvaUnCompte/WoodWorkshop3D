import { el } from '../utils/dom';

export interface EditableLabelOptions {
  value: number;
  unit: string;
  /** Shows the input (red) instead of the text. */
  active: boolean;
  editable: boolean;
  /** Smallest accepted value. */
  min?: number;
  className?: string;
  onActivate(): void;
  onCommit(value: number): void;
  onCancel(): void;
}

/** Blue value label that turns into a number input when clicked (Enter commits, Escape / blur cancels). */
export function editableLabel(options: EditableLabelOptions): HTMLElement {
  const { active, editable } = options;
  const text = `${Math.round(options.value * 10) / 10}`;
  let content: HTMLElement;
  if (active) {
    const input = el('input', { type: 'number', value: text, className: 'dimension-input' });
    input.addEventListener('keydown', (event) => {
      event.stopPropagation();
      const value = Number(input.value);
      if (event.key === 'Enter' && input.value !== '' && value >= (options.min ?? -Infinity)) {
        options.onCommit(value);
      } else if (event.key === 'Escape') {
        options.onCancel();
      }
    });
    input.addEventListener('blur', () => options.onCancel());
    requestAnimationFrame(() => input.select());
    content = input;
  } else {
    content = el('span', { textContent: `${text}${options.unit}` });
  }
  const classes = ['dimension-label', active && 'active', editable && 'editable', options.className];
  const div = el('div', { className: classes.filter(Boolean).join(' ') }, content);
  if (editable && !active) div.addEventListener('pointerdown', () => options.onActivate());
  return div;
}

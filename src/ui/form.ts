import { el } from '../utils/dom';

interface NumberOptions {
  min?: number;
  step?: number;
  unit?: string;
}

function field(label: string, input: HTMLElement, unit?: string): HTMLElement {
  return el(
    'label',
    { className: 'field' },
    el('span', { className: 'field-label', textContent: label }),
    input,
    unit ? el('span', { className: 'field-unit', textContent: unit }) : null,
  );
}

/** Numeric input committing on Enter / blur. Invalid values are reverted. */
export function numberField(
  label: string,
  value: number,
  onCommit: (value: number) => void,
  { min, step = 1, unit = 'mm' }: NumberOptions = {},
): HTMLElement {
  const input = el('input', {
    type: 'number',
    value: String(Math.round(value * 10) / 10),
    step: String(step),
  });
  // No `min` attribute: it would become the base of the steps (1, 11, 21… with a step of 10).
  input.addEventListener('change', () => {
    const parsed = Number(input.value);
    if (input.value === '' || Number.isNaN(parsed) || (min !== undefined && parsed < min)) {
      input.value = String(value);
      return;
    }
    onCommit(parsed);
  });
  return field(label, input, unit);
}

export function textField(label: string, value: string, onCommit: (value: string) => void): HTMLElement {
  const input = el('input', { type: 'text', value });
  input.addEventListener('change', () => {
    const trimmed = input.value.trim();
    if (trimmed) onCommit(trimmed);
    else input.value = value;
  });
  return field(label, input);
}

export function actionRow(
  ...actions: { text: string; onClick: () => void; danger?: boolean }[]
): HTMLElement {
  return el(
    'div',
    { className: 'card-actions' },
    ...actions.map((a) =>
      el('button', {
        type: 'button',
        className: a.danger ? 'tool-button danger' : 'tool-button',
        textContent: a.text,
        onclick: a.onClick,
      }),
    ),
  );
}

export function selectField(
  label: string,
  value: string,
  options: [value: string, text: string][],
  onCommit: (value: string) => void,
): HTMLElement {
  const select = el(
    'select',
    {},
    ...options.map(([option, text]) =>
      el('option', { value: option, textContent: text, selected: option === value }),
    ),
  );
  select.addEventListener('change', () => onCommit(select.value));
  return field(label, select);
}

export function readonlyField(label: string, text: string): HTMLElement {
  return field(label, el('span', { className: 'field-value', textContent: text }));
}

/** Inline input that commits on change; empty or invalid values are reverted. */
export function inlineInput(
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

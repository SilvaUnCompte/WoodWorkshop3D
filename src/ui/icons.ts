/** Inline SVG icons drawn with the current text colour, centred in their box whatever the font. */
const PATHS = {
  group:
    '<rect x="1.5" y="1.5" width="9" height="9" rx="1"/><rect x="5.5" y="5.5" width="9" height="9" rx="1"/>',
  eye: '<path d="M1 8s2.5-5 7-5 7 5 7 5-2.5 5-7 5-7-5-7-5z"/><circle cx="8" cy="8" r="2"/>',
  eyeOff: '<path d="M1 8s2.5-5 7-5 7 5 7 5-2.5 5-7 5-7-5-7-5z"/><path d="M2 14 14 2"/>',
} as const;

export type IconName = keyof typeof PATHS;

export function icon(name: IconName, size = 14): SVGSVGElement {
  const template = document.createElement('template');
  template.innerHTML =
    `<svg viewBox="0 0 16 16" width="${size}" height="${size}" fill="none" stroke="currentColor" ` +
    `stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">${PATHS[name]}</svg>`;
  return template.content.firstElementChild as SVGSVGElement;
}

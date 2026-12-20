/** Inline SVG icons drawn with the current text colour, centred in their box whatever the font. */
const PATHS = {
  group:
    '<rect x="1.5" y="1.5" width="9" height="9" rx="1"/><rect x="5.5" y="5.5" width="9" height="9" rx="1"/>',
  eye: '<path d="M1 8s2.5-5 7-5 7 5 7 5-2.5 5-7 5-7-5-7-5z"/><circle cx="8" cy="8" r="2"/>',
  eyeOff: '<path d="M1 8s2.5-5 7-5 7 5 7 5-2.5 5-7 5-7-5-7-5z"/><path d="M2 14 14 2"/>',
  bucket:
    '<path d="M2.5 6.5 7 2l5.5 5.5L8 12z"/><path d="M2.5 6.5h10"/>' +
    '<path d="M14 10s1 1.4 1 2.2a1 1 0 0 1-2 0c0-.8 1-2.2 1-2.2z"/>',
  drop: '<path d="M8 1.8S3.5 7 3.5 10a4.5 4.5 0 0 0 9 0C12.5 7 8 1.8 8 1.8z"/>',
  floor: '<path d="M1 13h14l-3-7H4z"/><path d="M8 6v7M2.5 9.5h11"/>',
  walls:
    '<rect x="1.5" y="2.5" width="13" height="11"/>' +
    '<path d="M1.5 6.2h13M1.5 9.8h13M6 2.5v3.7M10.5 6.2v3.6M6 9.8v3.7"/>',
  chevronUp: '<path d="M4 10l4-4 4 4"/>',
} as const;

export type IconName = keyof typeof PATHS;

export function icon(name: IconName, size = 14): SVGSVGElement {
  const template = document.createElement('template');
  template.innerHTML =
    `<svg viewBox="0 0 16 16" width="${size}" height="${size}" fill="none" stroke="currentColor" ` +
    `stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">${PATHS[name]}</svg>`;
  return template.content.firstElementChild as SVGSVGElement;
}

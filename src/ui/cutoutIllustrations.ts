/** Small SVG icons and "how to use" pictures of the cutout drawing tools. */
export const TOOLS = ['free', 'polygon', 'rectangle', 'circle', 'eraser', 'superEraser'] as const;
export type Tool = (typeof TOOLS)[number];

const BOARD = '<rect x="10" y="12" width="180" height="96" class="ill-board"/>';
const svg = (body: string) =>
  `<svg viewBox="0 0 200 120" xmlns="http://www.w3.org/2000/svg">${BOARD}${body}</svg>`;

export const TOOL_ICONS: Record<Tool, string> = {
  free: '<svg viewBox="0 0 24 24"><path d="M4 18c3-9 6 2 9-5s5-4 7-8" /></svg>',
  polygon:
    '<svg viewBox="0 0 24 24"><path d="M5 18 4 7l9-3 7 8-6 8z" /><g class="dots"><circle cx="5" cy="18" r="1.6"/><circle cx="4" cy="7" r="1.6"/><circle cx="13" cy="4" r="1.6"/><circle cx="20" cy="12" r="1.6"/><circle cx="14" cy="20" r="1.6"/></g></svg>',
  rectangle: '<svg viewBox="0 0 24 24"><rect x="4" y="6" width="16" height="12" /></svg>',
  circle: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8" /></svg>',
  eraser: '<svg viewBox="0 0 24 24"><path d="M9 20h11M4 15l9-9 6 6-8 8H8z" /><path d="m9 10 5 5" /></svg>',
  superEraser:
    '<svg viewBox="0 0 24 24"><path d="M9 20h11M4 15l9-9 6 6-8 8H8z" /><path d="M17 2l.8 2.2L20 5l-2.2.8L17 8l-.8-2.2L14 5l2.2-.8z" class="fill" /></svg>',
};

export const TOOL_PICTURES: Record<Tool, string> = {
  free: svg(
    '<path d="M40 40c20-25 50 5 70-10s40 10 45 30-30 35-55 30-35-10-45-25" class="ill-cut"/>' +
      '<path d="M55 65 40 40" class="ill-closing"/><circle cx="55" cy="65" r="4" class="ill-cursor"/>',
  ),
  polygon: svg(
    '<path d="M40 85 50 30l60-10 40 45" class="ill-cut"/><path d="M150 65 40 85" class="ill-closing"/>' +
      '<g class="ill-dots"><circle cx="40" cy="85" r="4"/><circle cx="50" cy="30" r="4"/><circle cx="110" cy="20" r="4"/><circle cx="150" cy="65" r="4"/></g>' +
      '<circle cx="40" cy="85" r="9" class="ill-target"/>',
  ),
  rectangle: svg(
    '<rect x="50" y="35" width="100" height="50" class="ill-cut"/><circle cx="50" cy="35" r="4" class="ill-cursor"/>' +
      '<circle cx="150" cy="85" r="4" class="ill-cursor"/><text x="100" y="26" class="ill-text">100 × 50</text>',
  ),
  circle: svg(
    '<circle cx="100" cy="60" r="32" class="ill-cut"/><path d="M100 60h32" class="ill-closing"/>' +
      '<circle cx="100" cy="60" r="3" class="ill-cursor"/><text x="100" y="22" class="ill-text">Ø 64</text>',
  ),
  eraser: svg(
    '<path d="M40 30h120v60H40z" class="ill-cut"/>' +
      '<rect x="75" y="28" width="50" height="64" class="ill-refill"/>' +
      '<path d="M100 24v72" class="ill-stroke"/><circle cx="100" cy="96" r="25" class="ill-brush"/>',
  ),
  superEraser: svg(
    '<path d="M25 30h55v55H25z" class="ill-cut"/><path d="M110 30h65v60h-65z" class="ill-cut ill-removed"/>' +
      '<path d="M120 40l45 40M165 40l-45 40" class="ill-cross"/><circle cx="142" cy="60" r="5" class="ill-cursor"/>',
  ),
};

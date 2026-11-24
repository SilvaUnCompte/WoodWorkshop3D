/** Scene palette of the dark blueprint theme. UI colours live in style.css as CSS variables. */
export const SCENE_COLORS = {
  background: 0x0c0d0f,
  gridMinor: 0x16181b,
  gridMajor: 0x272a2f,
  board: 0x34373c,
  boardEdge: 0xb9bec6,
  accent: 0x4fc3f7,
} as const;

/** How much the accent is mixed into a hovered board's colour. */
export const HOVER_MIX = 0.25;
export const SELECTED_MIX = 0.45;

/** Scene palette of the dark blueprint theme. UI colours live in style.css as CSS variables. */
export const SCENE_COLORS = {
  background: 0x0c0d0f,
  gridMinor: 0x16181b,
  gridMajor: 0x272a2f,
  board: 0x34373c,
  boardEdge: 0xb9bec6,
  accent: 0x4fc3f7,
  /** Contact face of the selected joint: lighter than the accent so it stands out on the boards. */
  contact: 0xd6f2ff,
  /** Grain lines on solid wood: warm, the only hint of wood in the blueprint. */
  grain: 0xa08868,
} as const;

/** How much the accent is mixed into a hovered board's colour. */
export const HOVER_MIX = 0.25;
export const SELECTED_MIX = 0.45;

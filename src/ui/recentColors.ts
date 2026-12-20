/** Colours last chosen in the colour picker, newest first, kept between visits. */
const STORAGE_KEY = 'woodworkshop3d/recentColors';
const MAX_RECENT = 5;

export function recentColors(): string[] {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    return Array.isArray(stored) ? stored.filter((c) => typeof c === 'string').slice(0, MAX_RECENT) : [];
  } catch {
    return [];
  }
}

/** Puts `color` first, the oldest one dropping out past five. */
export function rememberColor(color: string): void {
  const colors = [color, ...recentColors().filter((c) => c !== color)].slice(0, MAX_RECENT);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(colors));
}

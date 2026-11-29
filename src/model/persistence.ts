import { parseProject } from './schema';
import type { Store } from './Store';
import type { Project } from './types';

/**
 * Namespaced key: on GitHub Pages every project of the account shares the same origin,
 * hence the same localStorage.
 */
const STORAGE_KEY = 'woodworkshop3d/project';
const SAVE_DELAY_MS = 400;

export function loadSavedProject(): Project | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? parseProject(JSON.parse(raw)) : null;
  } catch (error) {
    console.warn('Ignoring invalid saved project', error);
    return null;
  }
}

export function saveProject(project: Project): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(project));
  } catch (error) {
    console.warn('Autosave failed', error);
  }
}

export function enableAutosave(store: Store): void {
  let timer: number | undefined;
  store.onChange((project) => {
    clearTimeout(timer);
    timer = window.setTimeout(() => saveProject(project), SAVE_DELAY_MS);
  });
}

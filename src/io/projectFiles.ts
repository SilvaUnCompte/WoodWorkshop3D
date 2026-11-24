import { parseProject } from '../model/schema';
import type { Store } from '../model/Store';
import { toast } from '../ui/toast';
import { downloadBlob, pickTextFile } from '../utils/download';

const BASE_NAME = 'woodworkshop3d';

export function exportJson(store: Store): void {
  const blob = new Blob([JSON.stringify(store.state, null, 2)], { type: 'application/json' });
  downloadBlob(blob, `${BASE_NAME}.json`);
}

/** Replaces the project with a JSON file chosen by the user. Returns true on success. */
export async function importJson(store: Store): Promise<boolean> {
  const text = await pickTextFile('.json,application/json');
  try {
    store.replace(parseProject(JSON.parse(text)));
    toast('Projet importé');
    return true;
  } catch (error) {
    console.warn('Invalid project file', error);
    toast("Fichier invalide : ce n'est pas un projet Woodworkshop3D", 'error');
    return false;
  }
}

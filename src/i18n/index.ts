import i18next from 'i18next';
import { en } from './en';
import { fr } from './fr';

export const LANGUAGES = ['en', 'fr'] as const;
export type Language = (typeof LANGUAGES)[number];

const STORAGE_KEY = 'woodworkshop3d/language';

function initialLanguage(): Language {
  const stored = localStorage.getItem(STORAGE_KEY);
  if (stored === 'en' || stored === 'fr') return stored;
  return navigator.language.startsWith('fr') ? 'fr' : 'en';
}

export const language: Language = initialLanguage();

void i18next.init({
  lng: language,
  fallbackLng: 'en',
  initAsync: false,
  resources: { en: { translation: en }, fr: { translation: fr } },
  interpolation: { escapeValue: false },
});

export const t = i18next.t.bind(i18next);

/** The whole UI is built once with the texts of the current language: switching reloads the page. */
export function setLanguage(next: Language): void {
  localStorage.setItem(STORAGE_KEY, next);
  location.reload();
}

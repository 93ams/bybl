import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import SafeStorage from '../utils/safeStorage';

import en from './locales/en.json';
import pt from './locales/pt.json';
import fr from './locales/fr.json';
import de from './locales/de.json';
import es from './locales/es.json';

export const LANGUAGE_KEY = '@bukz_app_language';

export interface LanguageOption {
  code: string;
  name: string;
  nativeName: string;
}

export const supportedLanguages: LanguageOption[] = [
  { code: 'en', name: 'English', nativeName: 'English' },
  { code: 'pt', name: 'Portuguese', nativeName: 'Português' },
  { code: 'fr', name: 'French', nativeName: 'Français' },
  { code: 'de', name: 'German', nativeName: 'Deutsch' },
  { code: 'es', name: 'Spanish', nativeName: 'Español' },
];

const getDeviceLanguage = (): string => {
  try {
    // Dynamic require so top-level module load never throws if ExpoLocalization native module is missing
    const Localization = require('expo-localization');
    if (Localization && typeof Localization.getLocales === 'function') {
      const locales = Localization.getLocales();
      if (locales && Array.isArray(locales) && locales.length > 0 && locales[0]?.languageCode) {
        const code = locales[0].languageCode.toLowerCase();
        if (['en', 'pt', 'fr', 'de', 'es'].includes(code)) {
          return code;
        }
      }
    }
  } catch (e) {
    // Fallback if expo-localization is not linked/available in native runtime
  }

  try {
    if (typeof Intl !== 'undefined' && Intl.DateTimeFormat) {
      const locale = Intl.DateTimeFormat().resolvedOptions().locale;
      if (locale) {
        const code = locale.split('-')[0].toLowerCase();
        if (['en', 'pt', 'fr', 'de', 'es'].includes(code)) {
          return code;
        }
      }
    }
  } catch (e) {
    // Ignore fallback errors
  }

  return 'en';
};

const resources = {
  en: { translation: en },
  pt: { translation: pt },
  fr: { translation: fr },
  de: { translation: de },
  es: { translation: es },
};

i18n.use(initReactI18next).init({
  resources,
  lng: getDeviceLanguage(),
  fallbackLng: 'en',
  interpolation: {
    escapeValue: false,
  },
  compatibilityJSON: 'v4',
});

// Asynchronously load user-saved language setting on start
export const initAppLanguage = async (): Promise<void> => {
  try {
    const savedLang = await SafeStorage.getItem(LANGUAGE_KEY);
    if (savedLang && ['en', 'pt', 'fr', 'de', 'es'].includes(savedLang)) {
      await i18n.changeLanguage(savedLang);
    }
  } catch (e) {
    // ignore
  }
};

SafeStorage.getItem(LANGUAGE_KEY).then((savedLang) => {
  if (savedLang && ['en', 'pt', 'fr', 'de', 'es'].includes(savedLang)) {
    i18n.changeLanguage(savedLang);
  }
}).catch(() => {});

export const changeAppLanguage = async (lang: string) => {
  if (['en', 'pt', 'fr', 'de', 'es'].includes(lang)) {
    await i18n.changeLanguage(lang);
    try {
      await SafeStorage.setItem(LANGUAGE_KEY, lang);
    } catch (e) {
      // ignore storage error
    }
  }
};

export default i18n;

import enTranslations from './locales/en.json' with {type: 'json'};
import nlTranslations from './locales/nl.json' with {type: 'json'};
import frTranslations from './locales/fr.json' with {type: 'json'};
import deTranslations from './locales/de.json' with {type: 'json'};
import hiTranslations from './locales/hi.json' with {type: 'json'};
import ptTranslations from './locales/pt.json' with {type: 'json'};
import bgTranslations from './locales/bg.json' with {type: 'json'};
import csTranslations from './locales/cs.json' with {type: 'json'};
import plTranslations from './locales/pl.json' with {type: 'json'};
import esTranslations from './locales/es.json' with {type: 'json'};
import itTranslations from './locales/it.json' with {type: 'json'};
import zhTWTranslations from './locales/zh-TW.json' with {type: 'json'};
import zhHKTranslations from './locales/zh-HK.json' with {type: 'json'};
import zhCNTranslations from './locales/zh-CN.json' with {type: 'json'};
import jaTranslations from './locales/ja.json' with {type: 'json'};
import svTranslations from './locales/sv.json' with {type: 'json'};
import cyTranslations from './locales/cy.json' with {type: 'json'};
import ltTranslations from './locales/lt.json' with {type: 'json'};
import lvTranslations from './locales/lv.json' with {type: 'json'};
import etTranslations from './locales/et.json' with {type: 'json'};
import arTranslations from './locales/ar.json' with {type: 'json'};
import trTranslations from './locales/tr.json' with {type: 'json'};
import daTranslations from './locales/da.json' with {type: 'json'};
import nbTranslations from './locales/nb.json' with {type: 'json'};
import fiTranslations from './locales/fi.json' with {type: 'json'};
import roTranslations from './locales/ro.json' with {type: 'json'};
import huTranslations from './locales/hu.json' with {type: 'json'};
import elTranslations from './locales/el.json' with {type: 'json'};
import ukTranslations from './locales/uk.json' with {type: 'json'};
import koTranslations from './locales/ko.json' with {type: 'json'};
import idTranslations from './locales/id.json' with {type: 'json'};
import viTranslations from './locales/vi.json' with {type: 'json'};

import {type Language, matchLanguage} from './languages.js';

export {
  SUPPORTED_LANGUAGES,
  contactLocale,
  matchLanguage,
  type Language,
} from './languages.js';

export type TranslationKey = string;

export interface Translations {
  pages: {
    unsubscribe: Record<string, string>;
    subscribe: Record<string, string>;
    manage: Record<string, string>;
    snooze: Record<string, string>;
    common: Record<string, string>;
  };
  email: {
    footer: Record<string, string>;
  };
}

const translationsMap: Record<Language['code'], Translations> = {
  'en': enTranslations,
  'nl': nlTranslations,
  'de': deTranslations,
  'fr': frTranslations,
  'hi': hiTranslations,
  'pt': ptTranslations,
  'bg': bgTranslations,
  'cs': csTranslations,
  'pl': plTranslations,
  'es': esTranslations,
  'it': itTranslations,
  'zh-TW': zhTWTranslations,
  'zh-HK': zhHKTranslations,
  'zh-CN': zhCNTranslations,
  'ja': jaTranslations,
  'sv': svTranslations,
  'cy': cyTranslations,
  'lt': ltTranslations,
  'lv': lvTranslations,
  'et': etTranslations,
  'ar': arTranslations,
  'tr': trTranslations,
  'da': daTranslations,
  'nb': nbTranslations,
  'fi': fiTranslations,
  'ro': roTranslations,
  'hu': huTranslations,
  'el': elTranslations,
  'uk': ukTranslations,
  'ko': koTranslations,
  'id': idTranslations,
  'vi': viTranslations,
};

/** The translations for a locale, or the English ones when we don't support its language. */
export function loadTranslations(locale: string): Translations {
  return translationsMap[matchLanguage(locale) ?? 'en'];
}

/**
 * Simple template string replacement
 * Example: interpolate("Hello {name}", { name: "World" }) => "Hello World"
 */
export function interpolate(template: string, values: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (_, key) => values[key] || `{${key}}`);
}

/**
 * Get nested translation value by dot notation path
 * Example: getTranslation(translations, "pages.unsubscribe.title")
 */
export function getTranslation(translations: Translations, path: string): string {
  const keys = path.split('.');
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let value: any = translations;

  for (const key of keys) {
    value = value?.[key];
    if (value === undefined) {
      console.warn(`Translation key not found: ${path}`);
      return path;
    }
  }

  return typeof value === 'string' ? value : path;
}

export class Translator {
  private translations: Translations;
  private languageCode: string;

  constructor(translations: Translations, languageCode: string) {
    this.translations = translations;
    this.languageCode = languageCode;
  }

  /**
   * Translate a key with optional interpolation
   * Example: t("pages.unsubscribe.description", { email: "user@example.com" })
   */
  t(key: string, values?: Record<string, string>): string {
    const translation = getTranslation(this.translations, key);
    return values ? interpolate(translation, values) : translation;
  }

  /** The direction the texts read in, for the `dir` of the element around them. */
  get dir(): 'ltr' | 'rtl' {
    return matchLanguage(this.languageCode) === 'ar' ? 'rtl' : 'ltr';
  }

  getLanguageCode(): string {
    return this.languageCode;
  }
}

export async function createTranslator(languageCode: string): Promise<Translator> {
  return createTranslatorSync(languageCode);
}

export function createTranslatorSync(languageCode: string): Translator {
  const translations = loadTranslations(languageCode);
  return new Translator(translations, languageCode);
}

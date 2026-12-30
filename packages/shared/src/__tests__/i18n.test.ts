import {describe, expect, it} from 'vitest';

import {contactLocale, createTranslatorSync, loadTranslations, matchLanguage, SUPPORTED_LANGUAGES} from '../i18n/index.js';

/** Every key with the placeholders of its text, such as `pages.snooze.status {date}`. */
function shape(value: object, path = ''): string[] {
  return Object.entries(value).flatMap(([key, child]) =>
    typeof child === 'string'
      ? [`${path}${key} ${(child.match(/\{\w+\}/g) ?? []).sort().join(' ')}`]
      : shape(child, `${path}${key}.`),
  );
}

describe('translations', () => {
  it.each(SUPPORTED_LANGUAGES.map(language => language.code))('%s has every text and placeholder English has', code => {
    expect(shape(loadTranslations(code)).sort()).toEqual(shape(loadTranslations('en')).sort());
  });
});

describe('matchLanguage', () => {
  it.each(SUPPORTED_LANGUAGES.map(language => language.code))('matches %s to itself', code => {
    expect(matchLanguage(code)).toBe(code);
  });

  it.each([
    ['fr-FR', 'fr'],
    ['nl-BE', 'nl'],
    ['pt-BR', 'pt'],
    ['fr_FR', 'fr'],
    [' FR ', 'fr'],
    ['de-Latn-AT', 'de'],
    ['no', 'nb'],
    ['nn-NO', 'nb'],
    ['nb-NO', 'nb'],
    ['ZH-tw', 'zh-TW'],
    ['zh', 'zh-CN'],
    ['zh-SG', 'zh-CN'],
    ['zh-Hans-CN', 'zh-CN'],
    ['zh-Hant', 'zh-TW'],
    ['zh-Hant-TW', 'zh-TW'],
    ['zh-Hant-HK', 'zh-HK'],
    ['zh-MO', 'zh-HK'],
  ])('matches %s to %s', (locale, code) => {
    expect(matchLanguage(locale)).toBe(code);
  });

  // `fil` must not become Finnish, nor `french` French
  it.each(['th', 'fil', 'french', '', '-', 'constructor'])('has no match for "%s"', locale => {
    expect(matchLanguage(locale)).toBeUndefined();
  });
});

describe('contactLocale', () => {
  it("uses the contact's locale when its language is supported, region included", () => {
    expect(contactLocale({locale: 'en-GB'}, 'fr')).toBe('en-GB');
    expect(contactLocale({locale: 'nl_BE'}, 'fr')).toBe('nl-BE');
  });

  it.each([[{locale: 'th-TH'}], [{locale: ''}], [{locale: 5}], [{plan: 'pro'}], [null], [['locale']]])(
    "uses the project's language for %j",
    data => {
      expect(contactLocale(data, 'fr')).toBe('fr');
    },
  );
});

describe('createTranslatorSync', () => {
  it('reads right to left in Arabic only', () => {
    expect(createTranslatorSync('ar-EG').dir).toBe('rtl');
    expect(SUPPORTED_LANGUAGES.filter(({code}) => createTranslatorSync(code).dir === 'rtl')).toHaveLength(1);
  });

  it('translates a regional locale, and falls back to English', () => {
    expect(createTranslatorSync('fr-FR').t('pages.common.error')).toBe('Erreur');
    expect(createTranslatorSync('th').t('pages.common.error')).toBe('Error');
  });
});
